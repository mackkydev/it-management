import express, { Router } from "express";
import { config } from "./config.js";
import { auth, errorHandler, locale, notFoundHandler, parseInput, securityHeaders } from "./http.js";
import { limits } from "./lib/rate-limit.js";
import { accessRoutes } from "./routes/access.js";
import { brandingRoutes, publicBrandingRoutes } from "./routes/branding.js";
import { orgUnitRoutes } from "./routes/org-units.js";
import { contractCategoryRoutes } from "./routes/contract-categories.js";
import { dropdownOptionRoutes } from "./routes/dropdown-options.js";
import { announcementRoutes, publicAnnouncementRoutes } from "./routes/announcements.js";
import { apiConnectionRoutes } from "./routes/api-connections.js";
import { approvalRouteRoutes } from "./routes/approval-routes.js";
import { assetRoutes } from "./routes/assets.js";
import { authRoutes, loginRoutes } from "./routes/auth.js";
import { itDataRoutes } from "./routes/it-data.js";
import { kpiRoutes } from "./routes/kpi.js";
import { otherPolicyRoutes } from "./routes/other-policies.js";
import { knowledgeRoutes } from "./routes/knowledge.js";
import { onboardingRoutes } from "./routes/onboarding.js";
import { messageRoutes } from "./routes/messages.js";
import { policyRoutes, publicPolicyRoutes } from "./routes/policy.js";
import { policyVersionRoutes } from "./routes/policy-versions.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { licenseInstallationRoutes } from "./routes/license-installations.js";
import { licenseRoutes } from "./routes/licenses.js";
import { locationRoutes } from "./routes/locations.js";
import { calendarRoutes, publicCalendarRoutes } from "./routes/calendar.js";
import { meetingRoutes } from "./routes/meeting-rooms.js";
import { vehicleRoutes } from "./routes/vehicles.js";
import { zoomRoutes } from "./routes/zoom.js";
import { vendorRoutes } from "./routes/vendors.js";
import { repairOrderRoutes } from "./routes/repair-orders.js";
import { fixedAssetRoutes } from "./routes/fixed-assets.js";
import { bookingScopeRoutes } from "./routes/booking-scope.js";
import { loanRoutes } from "./routes/loans.js";
import { vpnLoanRoutes } from "./routes/vpn-loans.js";
import { syncRoutes } from "./routes/sync.js";
import { requestCache } from "./lib/request-cache.js";
import { ticketRoutes } from "./routes/tickets.js";
import { userRoutes } from "./routes/users.js";

/**
 * REST API v1 (path/JSON เดิมจากยุค Laravel — frontend เรียกผ่าน API_URL)
 */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  // query string แบบ PHP (a[]=1) ไม่จำเป็น — ใช้ parser แบบง่าย
  app.set("query parser", "simple");

  // health check (เหมือน /up ของ Laravel)
  app.get("/up", (_req, res) => res.json({ status: "ok" }));

  const v1 = Router();
  v1.use(requestCache, securityHeaders, locale);
  v1.use(express.json({ limit: "1mb" }), express.urlencoded({ extended: false, limit: "1mb" }), parseInput);

  v1.use(loginRoutes, publicAnnouncementRoutes, publicPolicyRoutes, publicBrandingRoutes, publicCalendarRoutes);
  // ทุก endpoint ต่อจากนี้ต้อง login (auth:sanctum) + จำกัด 120 ครั้ง/นาที
  v1.use(auth, limits.api);
  v1.use(authRoutes, assetRoutes, licenseRoutes, locationRoutes, userRoutes, itDataRoutes, ticketRoutes, kpiRoutes, approvalRouteRoutes, licenseInstallationRoutes, announcementRoutes, syncRoutes, apiConnectionRoutes, accessRoutes, orgUnitRoutes, contractCategoryRoutes, dropdownOptionRoutes, brandingRoutes, calendarRoutes, meetingRoutes, vehicleRoutes, zoomRoutes, vendorRoutes, repairOrderRoutes, fixedAssetRoutes, bookingScopeRoutes, loanRoutes, vpnLoanRoutes, policyRoutes, policyVersionRoutes, otherPolicyRoutes, knowledgeRoutes, onboardingRoutes, messageRoutes, dashboardRoutes);

  app.use("/api/v1", v1);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
