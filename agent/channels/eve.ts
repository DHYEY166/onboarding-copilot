import { eveChannel } from "eve/channels/eve";
import { localDev, none, vercelOidc } from "eve/channels/auth";

// Public demo with fictional data: anonymous access is explicit (no login by design).
export default eveChannel({
  auth: [vercelOidc(), localDev(), none()],
});
