import React from "react";
import NumberFlow from "@number-flow/react";

/*
 * Price that animates its digits when the value changes (NumberFlow).
 * Same output as fmt() in Theme.js ("12.50 درهم" / "12.50 AED"), but the
 * number rolls to its new value instead of jumping.
 */
const FMT = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

export default function FlowPrice({ value }) {
  const n = Number(value);
  if (!Number.isFinite(n)) return <>—</>;
  const isAr = (localStorage.getItem("lang") || "en") === "ar";
  return (
    <>
      <NumberFlow value={n} format={FMT} locales="en-US" />
      {isAr ? " درهم" : " AED"}
    </>
  );
}
