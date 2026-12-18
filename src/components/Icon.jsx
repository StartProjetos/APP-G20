import {
  LayoutDashboard, Factory, Truck, PlusCircle, History, Building2, FileBarChart, ShieldCheck, Users, Settings,
  LogOut, Menu, X, RefreshCw, Download, FileSpreadsheet, FileText, Pencil, Search, CheckCircle2, AlertTriangle,
  Info, Clock, ChevronRight, Play, Flag, ClipboardCheck, PackageCheck, ListOrdered, Eye, Droplets, Smartphone, Wifi, WifiOff,
} from 'lucide-react';

const MAP = {
  dashboard: LayoutDashboard, factory: Factory, truck: Truck, plus: PlusCircle, history: History, building: Building2,
  report: FileBarChart, shield: ShieldCheck, users: Users, settings: Settings, logout: LogOut, menu: Menu, close: X,
  refresh: RefreshCw, download: Download, excel: FileSpreadsheet, pdf: FileText, edit: Pencil, search: Search,
  check: CheckCircle2, warn: AlertTriangle, info: Info, clock: Clock, chevron: ChevronRight, play: Play, flag: Flag,
  confirm: ClipboardCheck, shipped: PackageCheck, queue: ListOrdered, eye: Eye, drop: Droplets, phone: Smartphone,
  online: Wifi, offline: WifiOff,
};

export default function Icon({ name, size = 18, ...rest }) {
  const C = MAP[name] || Info;
  return <C size={size} aria-hidden="true" {...rest} />;
}
