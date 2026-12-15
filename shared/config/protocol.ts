// bump on any breaking drop/grab wire change; peers and the worker must
// agree exactly, and a missing header means a pre-v2 client
export const PROTOCOL_VERSION = 2;

export const PROTOCOL_HEADER = 'X-Deadrop-Protocol';
