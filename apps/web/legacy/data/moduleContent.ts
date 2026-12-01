import { contentA } from "./contentA";
import { contentB } from "./contentB";

export type { ModuleContent, Kpi, Col, ChartSpec, Series, Insight, Task, Report, LogRow, HelpItem } from "./contentA";

export const moduleContents = { ...contentA, ...contentB };

export const genericModules = Object.keys(moduleContents);
