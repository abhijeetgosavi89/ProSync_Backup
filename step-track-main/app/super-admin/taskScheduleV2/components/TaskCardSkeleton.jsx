import React from "react";
import { Card, CardBody, Skeleton } from "@heroui/react";

/**
 * TaskCardSkeleton
 * A pulsing skeletal representation of a Kanban task card.
 * Used during loading states to prevent layout shift and improve perceived performance.
 */
export default function TaskCardSkeleton() {
    return (
        <Card className="w-full shadow-sm border border-default-200/50">
            <CardBody className="p-3 space-y-3">
                {/* Header: Project Name & Actions */}
                <div className="flex items-start justify-between gap-2">
                    <div className="w-full space-y-1">
                        <Skeleton className="w-3/4 rounded-lg">
                            <div className="h-4 w-3/4 rounded-lg bg-default-200"></div>
                        </Skeleton>
                        <Skeleton className="w-1/2 rounded-lg">
                            <div className="h-3 w-1/2 rounded-lg bg-default-200"></div>
                        </Skeleton>
                    </div>
                    {/* Priority Badge & Action button skeleton */}
                    <div className="flex items-center gap-1 shrink-0">
                        <Skeleton className="rounded-full w-8 h-5">
                            <div className="w-8 h-5 rounded-full bg-default-200"></div>
                        </Skeleton>
                        <Skeleton className="rounded-full w-5 h-5">
                            <div className="w-5 h-5 rounded-full bg-default-200"></div>
                        </Skeleton>
                    </div>
                </div>

                {/* Client + Order Type */}
                <Skeleton className="w-2/3 rounded-lg">
                    <div className="h-3 w-2/3 rounded-lg bg-default-200"></div>
                </Skeleton>

                {/* Due date + hours row */}
                <div className="flex items-center justify-between mt-1">
                    <Skeleton className="w-20 rounded-lg">
                        <div className="h-3.5 w-20 rounded-lg bg-default-200"></div>
                    </Skeleton>
                    <Skeleton className="w-12 rounded-lg">
                        <div className="h-3.5 w-12 rounded-lg bg-default-200"></div>
                    </Skeleton>
                </div>

                {/* Team avatars row */}
                <div className="flex items-center gap-1 pt-1">
                    {[1, 2, 3].map((_, i) => (
                        <Skeleton key={i} className="flex rounded-full w-5 h-5">
                            <div className="w-5 h-5 rounded-full bg-default-200"></div>
                        </Skeleton>
                    ))}
                </div>
            </CardBody>
        </Card>
    );
}
