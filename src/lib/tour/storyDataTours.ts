import { request } from "@novelsync/story-data-client";
import type { TourRemote } from "./progress";
import type { TourRecord } from "./types";

// Web-only, so it lives in the app rather than the shared story-data client.
export const storyDataTours: TourRemote = {
  list: () =>
    request<(TourRecord & { tourId: string })[]>("/v1/me/tours", {
      auth: "required",
      label: "Tour progress request",
    }),
  put: async (tourId, record) => {
    await request(`/v1/me/tours/${tourId}`, {
      method: "PUT",
      body: record,
      auth: "required",
      label: "Tour progress save",
    });
  },
  remove: async (tourId) => {
    await request(`/v1/me/tours/${tourId}`, {
      method: "DELETE",
      auth: "required",
      label: "Tour progress reset",
    });
  },
};
