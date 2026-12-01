import {
  LayoutDashboard, ShoppingCart, Bot, MessagesSquare, Globe2, Truck, Bell, Boxes, Wallet,
  ShieldCheck, Plug, Sparkles, BadgeCheck, Wrench, DatabaseBackup, Factory, FlaskConical,
  ThermometerSnowflake, Users, Store, ClipboardList, UserCog, Megaphone, BookOpen, Workflow,
  AlertTriangle, BrainCircuit, Package, ScrollText, ArrowLeftRight, QrCode, MessageCircleMore,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const moduleIcons: Record<string, LucideIcon> = {
  M01: LayoutDashboard, M02: ShoppingCart, M03: Bot, M04: MessagesSquare, M05: Globe2,
  M06: Truck, M07: Bell, M08: Boxes, M09: Wallet, M10: ShieldCheck, M11: Plug, M12: Sparkles,
  M13: BadgeCheck, M14: Wrench, M15: DatabaseBackup, M16: Factory, M17: FlaskConical,
  M18: ThermometerSnowflake, M19: Users, M20: Store, M21: ClipboardList, M22: UserCog,
  M23: Megaphone, M24: BookOpen, M25: Workflow, M26: AlertTriangle, M27: BrainCircuit,
  M28: Package, M29: ScrollText, M30: ArrowLeftRight, M31: QrCode, M32: MessageCircleMore,
};

export const moduleTone: Record<string, string> = {
  M01: "brand", M02: "brand", M03: "violet", M04: "violet", M05: "info",
  M06: "info", M07: "warn", M08: "ok", M09: "ok", M10: "slate",
  M11: "slate", M12: "violet", M13: "brand", M14: "warn", M15: "info",
  M16: "warn", M17: "ok", M18: "info", M19: "brand", M20: "violet",
  M21: "warn", M22: "info", M23: "brand", M24: "ok", M25: "violet",
  M26: "danger", M27: "violet", M28: "brand", M29: "slate", M30: "ok", M31: "violet", M32: "info",
};
