// The reads this shop shares with other agent sites. Public policy facts only: no shopper, no order.
import { registerReads } from "../js/read-actions.js";

export const registerActions = (actions) => registerReads(actions, { availability: "bridge", callerOrigins: ["*"] });
