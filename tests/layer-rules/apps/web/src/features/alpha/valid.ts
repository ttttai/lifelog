import { useState } from "react";
import { helper } from "../../lib/helper";
import { local } from "./local";

export const useValue = () => useState(helper + local);
