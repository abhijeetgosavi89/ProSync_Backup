"use client";

import React from "react";
import { Package, KeyRound } from "lucide-react";
import { fmt, Card, Row, Empty } from "../ui";

export function AssetsTab({ data }) {
    return (
        <div className="grid gap-5 lg:grid-cols-2">
            <Card title={`Equipment (${data.assets.length})`} icon={Package}>
                {!data.assets.length ? <Empty>No equipment issued.</Empty> : data.assets.map((a) => (
                    <Row key={a._id} icon={Package} label={`${a.assetId?.assetTag || ""} · since ${fmt(a.assignedAt)}${a.status === "pending_return" ? " · return pending" : ""}`} value={`${a.assetId?.name || "—"}${a.quantity > 1 ? ` × ${a.quantity}` : ""}`} />
                ))}
            </Card>
            <Card title={`Licenses (${data.licenses.length})`} icon={KeyRound}>
                {!data.licenses.length ? <Empty>No license seats.</Empty> : data.licenses.map((l) => (
                    <Row key={l._id} icon={KeyRound} label={l.accountEmail || fmt(l.assignedAt)} value={l.subscriptionId?.name} />
                ))}
            </Card>
        </div>
    );
}
