"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useEmployees } from "@/app/hooks/useEmployees";

const nameOf = (e) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.email || "Unknown";

/**
 * Searchable employee picker (single or multi select) backed by the cached
 * useEmployees() directory. Only active employees are offered.
 *
 *   <EmployeeCombobox value={id} onChange={setId} />
 *   <EmployeeCombobox multiple value={ids} onChange={setIds} exclude={alreadyAssignedIds} />
 */
export function EmployeeCombobox({
    value,
    onChange,
    multiple = false,
    exclude = [],
    placeholder = "Select employee…",
    className,
    disabled,
}) {
    const [open, setOpen] = useState(false);
    const { data: employees = [], isLoading } = useEmployees({ includeArchived: false });

    const excluded = useMemo(() => new Set((exclude || []).map(String)), [exclude]);
    const options = useMemo(
        () =>
            employees
                .filter((e) => !e.isDeleted && !excluded.has(String(e._id)))
                .sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
        [employees, excluded]
    );
    const byId = useMemo(() => new Map(employees.map((e) => [String(e._id), e])), [employees]);

    const selectedIds = multiple ? (value || []).map(String) : value ? [String(value)] : [];

    const toggle = (id) => {
        if (multiple) {
            const set = new Set(selectedIds);
            set.has(id) ? set.delete(id) : set.add(id);
            onChange([...set]);
        } else {
            onChange(id === value ? "" : id);
            setOpen(false);
        }
    };

    const label = multiple
        ? selectedIds.length
            ? `${selectedIds.length} selected`
            : placeholder
        : selectedIds[0]
            ? nameOf(byId.get(selectedIds[0]))
            : placeholder;

    return (
        <div className={cn("space-y-2", className)}>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={disabled}
                        className="w-full justify-between font-normal"
                    >
                        <span className={cn("truncate", !selectedIds.length && "text-muted-foreground")}>
                            {isLoading ? "Loading employees…" : label}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-[--radix-popover-trigger-width] min-w-[280px]" align="start">
                    <Command
                        filter={(val, search) => (val.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}
                    >
                        <CommandInput placeholder="Search by name, email or department…" />
                        <CommandList className="max-h-72">
                            <CommandEmpty>No employee found.</CommandEmpty>
                            <CommandGroup>
                                {options.map((e) => {
                                    const id = String(e._id);
                                    const selected = selectedIds.includes(id);
                                    return (
                                        <CommandItem
                                            key={id}
                                            value={`${nameOf(e)} ${e.email || ""} ${e.department || ""} ${id}`}
                                            onSelect={() => toggle(id)}
                                        >
                                            <Check className={cn("mr-2 h-4 w-4", selected ? "opacity-100" : "opacity-0")} />
                                            <div className="min-w-0">
                                                <p className="truncate text-sm">{nameOf(e)}</p>
                                                <p className="truncate text-xs text-muted-foreground">
                                                    {[e.department, e.email].filter(Boolean).join(" · ")}
                                                </p>
                                            </div>
                                        </CommandItem>
                                    );
                                })}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>

            {multiple && selectedIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {selectedIds.map((id) => (
                        <span
                            key={id}
                            className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs"
                        >
                            {nameOf(byId.get(id))}
                            <button type="button" onClick={() => toggle(id)} className="hover:opacity-70" aria-label="Remove">
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

export default EmployeeCombobox;
