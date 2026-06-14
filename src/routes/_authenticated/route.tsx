// @ts-nocheck
import {
  createFileRoute,
  Outlet,
  redirect,
  Link,
  useRouterState,
  useNavigate,
} from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  ArrowLeftRight,
  ReceiptText,
  CalendarClock,
  Wallet,
  BarChart3,
  LogOut,
  Settings,
  Sparkles,
  BriefcaseBusiness,
  Bot,
  Building2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { AlertsBell } from "@/components/AlertsBell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthLayout,
});

type AppRole =
  | "owner"
  | "admin"
  | "finance_manager"
  | "sales_manager"
  | "project_manager"
  | "staff"
  | "viewer"
  | "manager"
  | "accountant";

type NavItem = {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
  group: "Operate" | "Manage" | "Control";
  roles?: AppRole[];
};

const nav: NavItem[] = [
  { to: "/dashboard", icon: LayoutDashboard, label: "Studio Overview", group: "Operate" },
  {
    to: "/accounts",
    icon: Building2,
    label: "Accounts & Cashflow",
    group: "Operate",
    roles: ["owner", "admin", "finance_manager", "accountant", "viewer"],
  },
  {
    to: "/transactions",
    icon: ArrowLeftRight,
    label: "Finance Ledger",
    group: "Operate",
    roles: ["owner", "admin", "finance_manager", "accountant", "staff", "viewer"],
  },
  {
    to: "/bills",
    icon: Wallet,
    label: "Bills & Retainers",
    group: "Operate",
    roles: ["owner", "admin", "finance_manager", "accountant", "project_manager", "viewer"],
  },
  {
    to: "/pipeline",
    icon: ReceiptText,
    label: "Brand Pipeline",
    group: "Manage",
    roles: ["owner", "admin", "sales_manager", "manager", "viewer"],
  },
  {
    to: "/projects",
    icon: BriefcaseBusiness,
    label: "Campaign Studio",
    group: "Manage",
    roles: ["owner", "admin", "project_manager", "manager", "staff", "viewer"],
  },
  { to: "/calendar", icon: CalendarClock, label: "Production Calendar", group: "Manage" },
  {
    to: "/ai-planner",
    icon: Bot,
    label: "Strategy Assistant",
    group: "Manage",
    roles: [
      "owner",
      "admin",
      "finance_manager",
      "sales_manager",
      "project_manager",
      "manager",
      "viewer",
    ],
  },
  {
    to: "/reports",
    icon: BarChart3,
    label: "Performance Reports",
    group: "Control",
    roles: [
      "owner",
      "admin",
      "finance_manager",
      "accountant",
      "sales_manager",
      "project_manager",
      "manager",
      "viewer",
    ],
  },
  {
    to: "/settings",
    icon: Settings,
    label: "Studio Settings",
    group: "Control",
    roles: ["owner", "admin"],
  },
] as const;

function hasAccess(item: NavItem, roles: AppRole[]) {
  if (!item.roles || item.roles.length === 0) return true;
  if (roles.includes("owner")) return true;
  return item.roles.some((role) => roles.includes(role));
}

function AuthLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  const { data: auth } = useQuery({
    queryKey: ["auth", "role-state"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user)
        return {
          user: null,
          roles: [] as AppRole[],
          profile: null as { full_name?: string | null; email?: string | null } | null,
        };
      const [{ data: roles }, { data: profile }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("profiles").select("full_name,email").eq("id", user.id).maybeSingle(),
      ]);
      return {
        user,
        roles: ((roles ?? []).map((r) => r.role) as AppRole[]) ?? [],
        profile: profile ?? { full_name: user.user_metadata?.full_name, email: user.email },
      };
    },
  });

  const roles = auth?.roles ?? [];
  const visibleNav = nav.filter((item) => hasAccess(item, roles));
  const current = nav.find((n) => path.startsWith(n.to));
  const primaryRole = roles[0] ?? "pending";

  const signOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <Sidebar collapsible="icon" className="border-sidebar-border">
          <SidebarHeader className="border-b border-sidebar-border">
            <div className="flex items-center gap-3 px-2 py-2">
              <img
                src="/branding/lofty-studios-icon.svg"
                alt="Lofty Studios"
                className="h-10 w-10 rounded-xl object-cover shadow-lg shrink-0"
              />
              <div className="group-data-[collapsible=icon]:hidden min-w-0">
                <div className="text-sm font-semibold tracking-[0.22em] text-sidebar-foreground leading-tight">
                  LOFTY STUDIOS
                </div>
                <div className="text-xs text-sidebar-foreground/65">Creative Operations Suite</div>
                <div className="mt-1 inline-flex rounded-full border border-sidebar-border px-2 py-0.5 text-[10px] uppercase tracking-wider text-sidebar-foreground/70">
                  Production v1.0
                </div>
              </div>
            </div>
          </SidebarHeader>
          <SidebarContent>
            {["Operate", "Manage", "Control"].map((group) => (
              <SidebarGroup key={group}>
                <SidebarGroupLabel>{group}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {visibleNav
                      .filter((item) => item.group === group)
                      .map((item) => (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton
                            asChild
                            isActive={path === item.to || path.startsWith(item.to + "/")}
                          >
                            <Link to={item.to} className="flex items-center gap-2">
                              <item.icon className="h-4 w-4" />
                              <span>{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarFooter className="border-t border-sidebar-border">
            <div className="group-data-[collapsible=icon]:hidden px-3 py-3">
              <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-3 text-sidebar-foreground">
                <div className="flex items-center gap-2 text-xs text-sidebar-foreground/70">
                  <ShieldCheck className="h-3.5 w-3.5" /> Access role
                </div>
                <div className="mt-1 text-sm font-medium capitalize">
                  {String(primaryRole).replaceAll("_", " ")}
                </div>
                <div className="mt-1 text-[11px] text-sidebar-foreground/50 truncate">
                  {auth?.profile?.email ?? auth?.user?.email}
                </div>
              </div>
            </div>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={signOut}>
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 border-b bg-card/95 backdrop-blur flex items-center px-4 gap-3 sticky top-0 z-10">
            <SidebarTrigger />
            <div className="h-5 w-px bg-border" />
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              <h1 className="text-sm font-medium text-foreground truncate">
                {current?.label ?? "Lofty Studios"}
              </h1>
              <Badge variant="secondary" className="hidden sm:inline-flex">
                Production v1.0
              </Badge>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <AlertsBell />
              <Button variant="ghost" size="sm" onClick={signOut}>
                <LogOut className="h-4 w-4 mr-2" /> Sign out
              </Button>
            </div>
          </header>
          <main className="flex-1 p-6 overflow-auto">
            {roles.length === 0 ? (
              <div className="max-w-2xl mx-auto mt-20 rounded-2xl border bg-card p-8 text-center shadow-sm">
                <UsersRound className="h-10 w-10 mx-auto text-muted-foreground" />
                <h2 className="mt-4 text-2xl font-semibold">Access waiting for owner approval</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your account is created, but no business role has been assigned yet. Ask the Owner
                  to open Studio Settings → Team & Roles and grant your access.
                </p>
                <Button className="mt-6" variant="outline" onClick={signOut}>
                  Sign out
                </Button>
              </div>
            ) : (
              <Outlet />
            )}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
