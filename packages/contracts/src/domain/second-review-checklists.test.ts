import { describe, expect, it } from "vitest";
import { SECOND_REVIEW_FORMS, selectSecondReviewForms } from "./second-review-checklists";

describe("second review checklists", () => {
  it("keeps seven official forms and 50 original items", () => {
    expect(SECOND_REVIEW_FORMS.map((form) => [form.key, form.items.length])).toEqual([
      ["hotel", 8],
      ["meal_kitchen", 8],
      ["environment", 9],
      ["experience", 6],
      ["shop", 4],
      ["food", 10],
      ["travel", 5],
    ]);
    expect(SECOND_REVIEW_FORMS.flatMap((form) => form.items).length).toBe(50);
    expect(SECOND_REVIEW_FORMS.find((form) => form.key === "travel")?.items[2]?.label).toBe("教育訓練");
    expect(SECOND_REVIEW_FORMS.find((form) => form.key === "hotel")?.items[0]?.id).toBe("hotel_01");
  });

  it("maps restaurant subtypes to the meal form and hotel plus meals to two forms", () => {
    expect(selectSecondReviewForms({ categoryCode: "CAT_01K" }).forms.map((form) => form.key)).toEqual(["meal_kitchen"]);
    expect(selectSecondReviewForms({ categoryCode: "CAT_01R" }).forms.map((form) => form.key)).toEqual(["meal_kitchen"]);
    expect(selectSecondReviewForms({ categoryCode: "CAT_01F" }).forms.map((form) => form.key)).toEqual(["meal_kitchen"]);
    expect(selectSecondReviewForms({
      categoryCode: "CAT_03",
      verificationChecks: { lodgingWithoutBreakfast: true, itemGuestRoom: true },
    }).forms.map((form) => form.key)).toEqual(["hotel"]);
    expect(selectSecondReviewForms({
      categoryCode: "CAT_03",
      verificationChecks: { lodgingWithBreakfast: true, itemGuestRoom: true, checkMealBreakfast: true },
    }).forms.map((form) => form.key)).toEqual(["hotel", "meal_kitchen"]);
    expect(selectSecondReviewForms({
      categoryCode: "CAT_03",
      formData: { lodgingWithBreakfast: true, itemGuestRoom: true, checkMealBreakfast: true },
    }).forms.map((form) => form.key)).toEqual(["hotel", "meal_kitchen"]);
  });

  it("does not silently map non-food products to food or shop", () => {
    const selected = selectSecondReviewForms({
      categoryCode: "CAT_02",
      verificationChecks: { productNonFood: true },
    });
    expect(selected.forms).toEqual([]);
    expect(selected.missingNonFoodProductForm).toBe(true);
  });
});
