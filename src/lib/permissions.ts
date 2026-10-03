import "server-only";

/** The capability catalogue and role defaults live in @zuari/shared so ZUARI Site can read the same list. */
export {
  CAPABILITIES, CAP_IDS, CAP_LABEL, CAP_GROUPS, DEFAULT_CAPS, ROLE_LABEL_FOR_TEMPLATE, isCapability,
  type Capability,
} from "@zuari/shared/permissions";
