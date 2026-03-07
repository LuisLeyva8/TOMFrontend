import { ComponentFixture, TestBed } from "@angular/core/testing";

import { CocinaLayout } from "./cocina-layout";

describe("CocinaLayout", () => {
  let component: CocinaLayout;
  let fixture: ComponentFixture<CocinaLayout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CocinaLayout],
    }).compileComponents();

    fixture = TestBed.createComponent(CocinaLayout);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });
});
