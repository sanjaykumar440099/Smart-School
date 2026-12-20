import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideTranslateService } from "@ngx-translate/core";
import { expect, it, vi } from "vitest";
import { ProfileMenuComponent } from "./profile-menu.component";

it("dismisses before signing out and never adds unassigned routes", () => {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideTranslateService()] });
  const view = TestBed.createComponent(ProfileMenuComponent);
  view.componentRef.setInput("userName", "School User");
  view.componentRef.setInput("userRole", "teacher");
  view.componentRef.setInput("userInitials", "SU");
  view.componentRef.setInput("schoolName", "Test School");
  view.componentRef.setInput("links", []);
  const dismiss = vi.fn();
  const signOut = vi.fn();
  view.componentInstance.dismiss.subscribe(dismiss);
  view.componentInstance.signOut.subscribe(signOut);
  view.detectChanges();
  expect(view.nativeElement.querySelectorAll("a")).toHaveLength(1);
  view.nativeElement.querySelector("button").click();
  expect(dismiss).toHaveBeenCalledBefore(signOut);
});
