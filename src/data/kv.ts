/**
 * Armazenamento chave/valor. O AsyncStorage no Android limita cada linha a ~2 MB,
 * então valores grandes são partidos em pedaços. A troca é segura contra queda:
 * grava os pedaços novos, depois o índice, e só então apaga os antigos.
 */
export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const MARK = '@chunks:';
export const CHUNK_SIZE = 400_000;

function parseIndex(raw: string | null): { gen: number; n: number } | null {
  const m = raw?.startsWith(MARK) ? /^(\d+):(\d+)$/.exec(raw.slice(MARK.length)) : null;
  return m ? { gen: Number(m[1]), n: Number(m[2]) } : null;
}
const part = (key: string, gen: number, i: number) => `${key}#${gen}.${i}`;

export function chunked(kv: KV, size = CHUNK_SIZE): KV {
  const drop = async (key: string, idx: { gen: number; n: number } | null) => {
    if (!idx) return;
    for (let i = 0; i < idx.n; i++) await kv.removeItem(part(key, idx.gen, i));
  };
  return {
    async getItem(key) {
      const raw = await kv.getItem(key);
      const idx = parseIndex(raw);
      if (!idx) return raw;
      let out = '';
      for (let i = 0; i < idx.n; i++) {
        const p = await kv.getItem(part(key, idx.gen, i));
        if (p === null) return raw; // incompleto: devolve algo não-JSON, tratado como corrompido
        out += p;
      }
      return out;
    },
    async setItem(key, value) {
      const old = parseIndex(await kv.getItem(key));
      if (value.length <= size) {
        await kv.setItem(key, value);
      } else {
        const gen = (old?.gen ?? 0) + 1;
        const n = Math.ceil(value.length / size);
        for (let i = 0; i < n; i++) await kv.setItem(part(key, gen, i), value.slice(i * size, (i + 1) * size));
        await kv.setItem(key, `${MARK}${gen}:${n}`);
      }
      await drop(key, old);
    },
    async removeItem(key) {
      const old = parseIndex(await kv.getItem(key));
      await kv.removeItem(key);
      await drop(key, old);
    },
  };
}

export function memoryKV(map: Map<string, string> = new Map()): KV {
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => void map.set(k, v),
    removeItem: async (k) => void map.delete(k),
  };
}
