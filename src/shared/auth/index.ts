// ประตูหน้าของ shared/auth
export {
  createSession,
  deleteSession,
  deleteSessionsOfUser,
  findActiveSession,
} from "./session-store";
export type {
  SessionClient,
  SessionIdentity,
  SessionRecord,
} from "./session-store";

export { PERMISSIONS } from "./permissions";
export type { Permission, Scope } from "./permissions";

export { loadCurrentUser } from "./current-user";
export type { CurrentUser } from "./current-user";

export { authorize, checkPermission } from "./authorize";
export type { DeniedAuditInfo, ResourceContext } from "./authorize";
