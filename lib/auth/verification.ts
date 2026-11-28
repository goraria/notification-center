import { createServiceVerification } from "@/modules/structure/service-verification";
import { applicationNamespaces, notificationReadScopes, notificationWriteScopes } from "@/utils/constant";
import { authUrl, nodeEnv } from "@/utils/environment";

export const {
  serviceTokenConfiguration,
  verifyServiceRequest,
  serviceAuthFailure,
  serviceResourceMetadata,
} = createServiceVerification({
  service: "notify",
  authUrl,
  nodeEnv,
  applications: applicationNamespaces,
  scopeFor: (application, access) => (access === "read" ? notificationReadScopes : notificationWriteScopes)[application],
});
