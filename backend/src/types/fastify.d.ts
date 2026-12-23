import "fastify";
import type { UpstreamTrace } from "../observability/upstream.js";
import type { LedgerRepository } from "../repositories/LedgerRepository.js";

declare module "fastify" {
  interface FastifyRequest {
    /** Calls this request made to other services and how long each took (plugins/timing.ts). */
    upstream: UpstreamTrace;
    authUser: {
      id: string;
      email?: string;
      /**
       * Unix seconds of the last time this session was opened with a password, read from the verified token's `amr`
       * claim. It survives token refreshes, so it says when the password was typed, not when the token was issued.
       */
      passwordSignInAt?: number;
      /** Set when the token belongs to an assistant connected through OAuth, not to the app itself. Only /mcp accepts those. */
      oauthClientId?: string;
    };
  }

  interface FastifyInstance {
    ledger: LedgerRepository;
  }
}
