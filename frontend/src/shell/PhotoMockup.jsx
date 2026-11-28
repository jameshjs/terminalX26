// A merch mockup on a real product photo (tee, hoodie, cap, bottle), with the logo printed into it.
// Built on MerchArt, which draws the photo for these shapes, so dragging and export keep working.
import React from "react";
import MerchArt, { PHOTOS } from "./MerchArt.jsx";

export const PHOTO_SHAPES = Object.keys(PHOTOS);
export const CATALOG_TO_PHOTO = { tshirt: "tee", hoodie: "hoodie", cap: "cap", bottle: "bottle" };

export default function PhotoMockup({ shape = "tee", logo, color, title, eventName, ...rest }) {
  const words = (eventName || "").trim();
  return <MerchArt shape={shape} logo={logo} color={color || "#ffffff"} title={title} mark={words.slice(0, 14) || "VF"} {...rest} />;
}
