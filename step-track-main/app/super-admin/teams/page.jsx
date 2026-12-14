"use client";
import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PostCall, PutCall, PatchCall } from "@/app/assets/apicall";
import { useTeams } from "@/hooks/useTeams";
import { useEmployees } from "@/app/hooks/useEmployees";
import { getPermissions } from "@/app/utilities/permissions";
import { canManageRestricted } from "@/app/utilities/restrictedAdmins";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Edit, RefreshCw, Search, Check, Users, Star, EyeOff, Eye, Building2, X } from "lucide-react";

const EMPTY = { name: "", description: "", members: [], leaders: [], clients: [] };
const empName = (e) => e?.fullName || [e?.firstName, e?.lastName].filter(Boolean).join(" ") || e?.name || "Unknown";
const idOf = (x) => String(x && typeof x === "object" ? x._id : x);

/** Searchable checklist: pick any number of rows. Rows can be reused across teams. */
function CheckList({ rows, selected, onToggle, placeholder, empty, renderExtra }) {
    const [q, setQ] = useState("");
    const list = useMemo(() => {
        const t = q.trim().toLowerCase();
        return t ? rows.filter((r) => r.label.toLowerCase().includes(t)) : rows;
    }, [rows, q]);
    return (
        <div className="rounded-md border">
            <div className="relative border-b">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="h-9 border-0 pl-8 focus-visible:ring-0" />
            </div>
            <div className="max-h-52 overflow-y-auto p-1">
                {!list.length && <p className="p-3 text-center text-xs text-muted-foreground">{empty}</p>}
                {list.map((r) => {
                    const on = selected.includes(r.id);
                    return (
                        <div key={r.id} className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm ${on ? "bg-accent" : "hover:bg-muted"}`}>
                            <button type="button" onClick={() => onToggle(r.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary ${on ? "bg-primary text-primary-foreground" : "opacity-50"}`}>{on && <Check className="h-3 w-3" />}</span>
                                <span className="truncate">{r.label}</span>
                            </button>
                            {on && renderExtra?.(r)}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function TeamsPage() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();
    const permissions = getPermissions(user?.userRole, "teams") || { canView: true, canAdd: true, canEdit: true, canDelete: true };

    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingTeam, setEditingTeam] = useState(null);
    const [toggleTeam, setToggleTeam] = useState(null); // team awaiting enable/disable confirmation
    const [searchTerm, setSearchTerm] = useState("");
    const [showDisabled, setShowDisabled] = useState(false);
    const [formData, setFormData] = useState(EMPTY);

    const { allTeams, isLoading, refetch } = useTeams();
    const { data: employees = [] } = useEmployees({ includeArchived: false, enabled: dialogOpen });
    const { data: clients = [] } = useQuery({
        queryKey: ["clients", "for-teams"],
        enabled: !!user?.token && dialogOpen,
        staleTime: 10 * 60 * 1000,
        queryFn: async () => {
            const res = await PostCall("client/get-all-clients-v2", { limit: 1000, filter: "all" }, user.token);
            return res?.data?.clients || res?.data?.data || [];
        },
    });

    const employeeRows = useMemo(() => employees.map((e) => ({ id: String(e._id), label: empName(e) })).sort((a, b) => a.label.localeCompare(b.label)), [employees]);
    const clientRows = useMemo(() => clients.map((c) => ({ id: String(c._id), label: c.name })).sort((a, b) => a.label.localeCompare(b.label)), [clients]);
    const nameOf = useMemo(() => {
        const m = new Map(employeeRows.map((r) => [r.id, r.label]));
        // people already on the team still show by name even when they are archived / not in the active list
        allTeams.forEach((t) => (t.members || []).forEach((e) => { if (e && typeof e === "object" && !m.has(String(e._id))) m.set(String(e._id), empName(e)); }));
        return m;
    }, [employeeRows, allTeams]);

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["teams"] });

    const saveMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = id ? await PutCall(`v1/teams/${id}`, data, user.token) : await PostCall("v1/teams", data, user.token);
            if (!res?.data?.success) throw new Error(res?.data?.error || "Could not save the team");
            return res.data;
        },
        onSuccess: (_, v) => {
            invalidate();
            toast.success(v.id ? "Team updated" : "Team added");
            setDialogOpen(false);
            setEditingTeam(null);
            setFormData(EMPTY);
        },
        onError: (e) => toast.error(e.message || "Could not save the team"),
    });

    const statusMutation = useMutation({
        mutationFn: async ({ id, isActive }) => {
            const res = await PatchCall(`v1/teams/${id}/status`, { isActive }, user.token);
            if (!res?.data?.success) throw new Error(res?.data?.message || res?.data?.error || "Could not change the team");
            return res.data;
        },
        onSuccess: (d) => {
            invalidate();
            toast.success(d.message || "Team updated");
            setToggleTeam(null);
        },
        onError: (e) => toast.error(e.message || "Could not change the team"),
    });

    const openAdd = () => {
        setEditingTeam(null);
        setFormData(EMPTY);
        setDialogOpen(true);
    };
    const openEdit = (team) => {
        setEditingTeam(team);
        setFormData({
            name: team.name || "",
            description: team.description || "",
            members: (team.members || []).map(idOf),
            leaders: (team.leaders || []).map(idOf),
            clients: (team.clients || []).map(idOf),
        });
        setDialogOpen(true);
    };
    const toggle = (key, id) =>
        setFormData((p) => {
            const has = p[key].includes(id);
            const next = has ? p[key].filter((x) => x !== id) : [...p[key], id];
            // un-picking a member also removes them as leader
            return { ...p, [key]: next, ...(key === "members" && has ? { leaders: p.leaders.filter((l) => l !== id) } : {}) };
        });
    const toggleLeader = (id) =>
        setFormData((p) => ({ ...p, leaders: p.leaders.includes(id) ? p.leaders.filter((l) => l !== id) : [...p.leaders, id] }));

    const handleSave = () => {
        if (!formData.name.trim()) {
            toast.error("Please enter a name");
            return;
        }
        saveMutation.mutate({
            id: editingTeam?._id,
            data: { name: formData.name.trim(), description: formData.description.trim(), members: formData.members, leaders: formData.leaders, clients: formData.clients },
        });
    };

    const visible = allTeams
        .filter((t) => showDisabled || t.isActive !== false)
        .filter((t) => t.name.toLowerCase().includes(searchTerm.toLowerCase()));
    const disabledCount = allTeams.filter((t) => t.isActive === false).length;

    if (!permissions?.canView) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <Card className="p-6"><p className="text-gray-500">You don&apos;t have permission to view this page.</p></Card>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Teams Management</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Each team has employees, team leaders (several allowed) and clients. An employee or client can be in many teams. A disabled team is hidden when adding new work; old tasks and reports keep it.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} /> Refresh
                    </Button>
                    {permissions?.canAdd && (
                        <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" /> Add Team</Button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
                <div className="relative max-w-md flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <Input placeholder="Search teams..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Switch checked={showDisabled} onCheckedChange={setShowDisabled} />
                    Show disabled{disabledCount ? ` (${disabledCount})` : ""}
                </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {isLoading ? (
                    [1, 2, 3].map((i) => (
                        <Card key={i} className="p-4"><Skeleton className="h-6 w-2/3 mb-2" /><Skeleton className="h-4 w-full mb-4" /><Skeleton className="h-20 w-full" /></Card>
                    ))
                ) : visible.length === 0 ? (
                    <Card className="col-span-full p-8 text-center">
                        <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                        <p className="text-gray-500">No teams found</p>
                    </Card>
                ) : (
                    visible.map((team) => {
                        const off = team.isActive === false;
                        const leaders = team.leaders || [];
                        const leaderIds = new Set(leaders.map(idOf));
                        const others = (team.members || []).filter((m) => !leaderIds.has(idOf(m)));
                        return (
                            <Card key={team._id} className={`overflow-hidden transition-shadow duration-200 hover:shadow-lg ${off ? "opacity-70 border-dashed" : ""}`}>
                                <CardHeader className="pb-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="bg-blue-100 p-2 rounded-full dark:bg-blue-900/20"><Users className="w-5 h-5 text-blue-600 dark:text-blue-400" /></div>
                                            <div className="min-w-0">
                                                <CardTitle className="text-lg truncate">{team.name}</CardTitle>
                                                {team.description && <CardDescription className="mt-1 line-clamp-2">{team.description}</CardDescription>}
                                            </div>
                                        </div>
                                        <Badge variant={off ? "secondary" : "success"}>{off ? "Disabled" : "Active"}</Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-2 text-xs">
                                    <div>
                                        <span className="font-semibold text-muted-foreground">Team leaders</span>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            {leaders.length ? leaders.map((l) => (
                                                <Badge key={idOf(l)} variant="secondary" className="gap-1"><Star className="h-3 w-3 text-amber-500" />{empName(l)}</Badge>
                                            )) : <span className="text-muted-foreground">None</span>}
                                        </div>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-muted-foreground">Employees ({(team.members || []).length})</span>
                                        <p className="mt-1 text-muted-foreground line-clamp-2">
                                            {others.length ? others.slice(0, 8).map(empName).join(", ") + (others.length > 8 ? ` +${others.length - 8}` : "") : "—"}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-muted-foreground">Clients ({(team.clients || []).length})</span>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            {(team.clients || []).length ? team.clients.slice(0, 6).map((c) => (
                                                <Badge key={idOf(c)} variant="outline" className="gap-1"><Building2 className="h-3 w-3" />{c.name || "Client"}</Badge>
                                            )) : <span className="text-muted-foreground">None</span>}
                                            {(team.clients || []).length > 6 && <span className="text-muted-foreground">+{team.clients.length - 6}</span>}
                                        </div>
                                    </div>
                                    {(permissions?.canEdit || permissions?.canDelete) && (
                                        <div className="flex justify-end gap-2 pt-3 border-t">
                                            {permissions?.canEdit && (
                                                <Button variant="outline" size="sm" onClick={() => openEdit(team)}><Edit className="w-4 h-4 mr-1" /> Edit</Button>
                                            )}
                                            {permissions?.canEdit && canManageRestricted(user) && (
                                                <Button variant="ghost" size="sm" onClick={() => setToggleTeam(team)} className={off ? "text-emerald-700 hover:bg-emerald-50" : "text-amber-700 hover:bg-amber-50"}>
                                                    {off ? <><Eye className="w-4 h-4 mr-1" /> Enable</> : <><EyeOff className="w-4 h-4 mr-1" /> Disable</>}
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })
                )}
            </div>

            {/* Add / edit */}
            <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) { setDialogOpen(false); setEditingTeam(null); } }}>
                <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingTeam ? "Edit Team" : "Add Team"}</DialogTitle>
                        <DialogDescription>Choose the employees and clients of this team. Mark any number of employees as team leaders (star).</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-2 md:grid-cols-2">
                        <div className="space-y-4 md:col-span-2">
                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <label className="text-sm font-medium mb-1.5 block">Name *</label>
                                    <Input placeholder="e.g., Structural, Architectural, MEP" value={formData.name} onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="text-sm font-medium mb-1.5 block">Description</label>
                                    <Textarea placeholder="Describe the team's responsibility..." value={formData.description} onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))} rows={1} />
                                </div>
                            </div>
                        </div>
                        <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-900/10">
                            <label className="text-sm font-semibold mb-1.5 flex items-center gap-1.5"><Star className="h-4 w-4 fill-amber-500 text-amber-500" /> Team Leader(s) <span className="font-normal text-muted-foreground">({formData.leaders.length})</span></label>
                            <div className="flex flex-wrap items-center gap-2">
                                {formData.leaders.map((id) => (
                                    <Badge key={id} variant="secondary" className="gap-1 bg-amber-100 text-amber-900">
                                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />{nameOf.get(id) || "Employee"}
                                        <button type="button" onClick={() => toggleLeader(id)} aria-label="Remove team leader"><X className="h-3 w-3" /></button>
                                    </Badge>
                                ))}
                                <select
                                    className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                                    value=""
                                    onChange={(e) => {
                                        const id = e.target.value;
                                        if (!id) return;
                                        // a leader is always also a member of the team
                                        setFormData((p) => ({ ...p, leaders: p.leaders.includes(id) ? p.leaders : [...p.leaders, id], members: p.members.includes(id) ? p.members : [...p.members, id] }));
                                    }}
                                >
                                    <option value="">+ Add team leader…</option>
                                    {employeeRows.filter((r) => !formData.leaders.includes(r.id)).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                                </select>
                            </div>
                            <p className="mt-1.5 text-[11px] text-muted-foreground">Several leaders are allowed. A leader is also added as a member and shows in the Task Schedule Team Leader column.</p>
                        </div>
                        <div>
                            <label className="text-sm font-medium mb-1.5 block">Employees <span className="font-normal text-muted-foreground">({formData.members.length} selected · {formData.leaders.length} leader{formData.leaders.length === 1 ? "" : "s"})</span></label>
                            <CheckList
                                rows={employeeRows}
                                selected={formData.members}
                                onToggle={(id) => toggle("members", id)}
                                placeholder="Search employees..."
                                empty="No employees found"
                                renderExtra={(r) => (
                                    <button type="button" onClick={() => toggleLeader(r.id)} title={formData.leaders.includes(r.id) ? "Team leader: click to remove" : "Make team leader"}
                                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${formData.leaders.includes(r.id) ? "bg-amber-100 text-amber-800" : "text-muted-foreground hover:bg-muted"}`}>
                                        <Star className={`h-3 w-3 ${formData.leaders.includes(r.id) ? "fill-amber-500 text-amber-500" : ""}`} /> TL
                                    </button>
                                )}
                            />
                            {formData.members.some((id) => !employeeRows.find((r) => r.id === id)) && (
                                <p className="mt-1 text-[11px] text-muted-foreground">Also on the team (not in the active list): {formData.members.filter((id) => !employeeRows.find((r) => r.id === id)).map((id) => nameOf.get(id) || "—").join(", ")}</p>
                            )}
                        </div>
                        <div>
                            <label className="text-sm font-medium mb-1.5 block">Clients <span className="font-normal text-muted-foreground">({formData.clients.length} selected)</span></label>
                            <CheckList rows={clientRows} selected={formData.clients} onToggle={(id) => toggle("clients", id)} placeholder="Search clients..." empty="No clients found" />
                            {formData.clients.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                    {formData.clients.map((id) => (
                                        <Badge key={id} variant="secondary" className="gap-1">
                                            {clientRows.find((r) => r.id === id)?.label || "Client"}
                                            <button type="button" onClick={() => toggle("clients", id)} aria-label="Remove client"><X className="h-3 w-3" /></button>
                                        </Badge>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => { setDialogOpen(false); setEditingTeam(null); }}>Cancel</Button>
                        <Button onClick={handleSave} disabled={saveMutation.isPending}>
                            {saveMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : editingTeam ? <Check className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                            {editingTeam ? "Update" : "Add"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Disable / enable confirmation */}
            <Dialog open={!!toggleTeam} onOpenChange={(o) => { if (!o) setToggleTeam(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{toggleTeam?.isActive === false ? "Enable team" : "Disable team"}</DialogTitle>
                        <DialogDescription>
                            {toggleTeam?.isActive === false
                                ? `"${toggleTeam?.name}" will be offered again when adding new tasks and order types.`
                                : `"${toggleTeam?.name}" will be hidden when adding new tasks, order types and projects. Nothing is deleted: tasks that already use this team keep working, and it still shows in reports and filters for older tasks. You can enable it again any time.`}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setToggleTeam(null)}>Cancel</Button>
                        <Button onClick={() => statusMutation.mutate({ id: toggleTeam._id, isActive: toggleTeam.isActive === false })} disabled={statusMutation.isPending}>
                            {statusMutation.isPending && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
                            {toggleTeam?.isActive === false ? "Enable" : "Disable"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
