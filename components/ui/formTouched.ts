"use client";

import { createContext } from "react";

/** Tells the surrounding Modal that the user changed something. Select and DatePicker call it; typing is seen by the Modal itself. */
export const FormTouchedContext = createContext<() => void>(() => {});
