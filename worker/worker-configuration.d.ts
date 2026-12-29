interface Env {
  DROP_STORE: KVNamespace;

  // Learn more at https://developers.cloudflare.com/workers/runtime-apis/durable-objects/
  PEER_SERVER: DurableObjectNamespace;


  // secrets
  CLERK_SECRET_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;

  // Transitional: reads drops opened before the KV cutover
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;

  TURSO_PLATFORM_API_TOKEN: string;

  // Shared secret for first-party service-to-service calls
  WORKER_SERVICE_TOKEN: string;

  // TURN server credentials
  TURN_KEY_ID: string;
  TURN_KEY_API_TOKEN: string;

  // oldest drop protocol /drop accepts; unset means no gate
  MIN_PROTOCOL_VERSION?: string;
}
