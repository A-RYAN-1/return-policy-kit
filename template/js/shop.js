import { POLICY } from "./policy.js";
import { ReturnRules } from "./return-rules.js";

/** This shop's policy, ready to answer. */
export const RULES = new ReturnRules(POLICY);
