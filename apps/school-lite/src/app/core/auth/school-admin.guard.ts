import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { SessionService } from "./session.service";
import { SidebarService } from "../navigation/sidebar.service";
export const schoolAdminGuard: CanActivateFn = async (route, state) => {
  const auth = inject(SessionService),
    router = inject(Router),
    nav = inject(SidebarService),
    session = auth.session();
  if (
    session?.kind !== "school" ||
    !session.role ||
    ["TEACHER", "PARENT"].includes(session.role) ||
    !(await auth.refreshIfNeeded())
  ) {
    nav.clear();
    return router.parseUrl("/login");
  }
  if (route.routeConfig?.path === "school") return true;
  await nav.refresh();
  if (nav.can(state.url)) return true;
  nav.denied.set(true);
  return router.parseUrl(nav.landing());
};
