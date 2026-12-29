// Real-world build: NO fake/demo seed arrays. All data is persisted in the FastAPI database.
import type { AuditLogEntry, Enquiry, Property, User, VisitRequest } from '../types';

export const EMPTY_USERS: User[] = [];
export const EMPTY_PROPERTIES: Property[] = [];
export const EMPTY_ENQUIRIES: Enquiry[] = [];
export const EMPTY_VISITS: VisitRequest[] = [];
export const EMPTY_AUDIT_LOGS: AuditLogEntry[] = [];
