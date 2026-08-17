"use client";
import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import {
    Search, Filter, Plus, CheckCircle2, Clock,
    AlertCircle, MessageSquare, ChevronRight, User, LifeBuoy
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";

const STATUS_COLORS = {
    'Open': 'bg-blue-500',
    'In Progress': 'bg-amber-500',
    'Resolved': 'bg-green-500',
    'Closed': 'bg-slate-500'
};

const PRIORITY_COLORS = {
    'High': 'text-red-500 bg-red-500/10',
    'Medium': 'text-amber-500 bg-amber-500/10',
    'Low': 'text-blue-500 bg-blue-500/10'
};

const HelpDeskPage = () => {
    const user = useSelector((state) => state.user.user);
    const [tickets, setTickets] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [activeTab, setActiveTab] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newTicket, setNewTicket] = useState({
        subject: "", description: "", category: "General", priority: "Medium"
    });
    const [comment, setComment] = useState("");

    useEffect(() => {
        if (user?.token) fetchTickets();
    }, [user?.token, activeTab]);

    const fetchTickets = async () => {
        setIsLoading(true);
        try {
            const query = activeTab === 'my'
                ? `?filter=my`
                : activeTab === 'assigned'
                    ? `?filter=assigned`
                    : '';

            const response = await GetCall(`tickets/list${query}`, null, user?.token);
            if (response?.success) {
                setTickets(response.data);
            }
        } catch (error) {
            console.error("Error fetching tickets:", error);
            toast.error("Failed to load tickets");
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateTicket = async () => {
        if (!newTicket.subject || !newTicket.description) {
            toast.error("Please fill in all required fields");
            return;
        }

        try {
            const response = await PostCall("tickets/create", newTicket, user?.token);
            if (response?.success) {
                toast.success("Ticket created successfully!");
                setIsCreateOpen(false);
                setNewTicket({ subject: "", description: "", category: "General", priority: "Medium" });
                fetchTickets();
            } else {
                toast.error(response?.message || "Failed to create ticket");
            }
        } catch (error) {
            console.error("Error creating ticket:", error);
            toast.error("Failed to create ticket");
        }
    };

    const handleStatusUpdate = async (ticketId, newStatus) => {
        try {
            const response = await PutCall(`tickets/${ticketId}`, { status: newStatus }, user?.token);
            if (response?.success) {
                toast.success(`Ticket marked as ${newStatus}`);
                fetchTickets(); // Refresh list

                // Update local selected ticket if open
                if (selectedTicket?._id === ticketId) {
                    setSelectedTicket(prev => ({ ...prev, status: newStatus }));
                }
            } else {
                toast.error("Failed to update status");
            }
        } catch (error) {
            console.error("Error updating status:", error);
            toast.error("Failed to update status");
        }
    };

    const handleAddComment = async () => {
        if (!comment.trim()) return;

        try {
            const response = await PostCall(`tickets/${selectedTicket._id}/comment`, { content: comment }, user?.token);
            if (response?.success) {
                setComment("");
                // Refresh specific ticket details or list
                // For simplicity, just update the local state manually or re-fetch
                const updatedTicket = {
                    ...selectedTicket,
                    comments: [
                        ...selectedTicket.comments,
                        {
                            content: comment,
                            author: user._id, // Ideally get from response populate
                            createdAt: new Date().toISOString()
                        }
                    ]
                };
                setSelectedTicket(updatedTicket);
                toast.success("Comment added");
            }
        } catch (error) {
            console.error("Error adding comment:", error);
            toast.error("Failed to add comment");
        }
    };

    const filteredTickets = tickets.filter(t =>
        t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-400 to-purple-400 bg-clip-text text-transparent">
                        Help Desk
                    </h1>
                    <p className="text-muted-foreground mt-1">Manage support requests and issues.</p>
                </div>

                <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-violet-600 hover:bg-violet-700">
                            <Plus className="mr-2 h-4 w-4" /> New Ticket
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Create New Ticket</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 mt-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Subject</label>
                                <Input
                                    placeholder="Brief summary of the issue"
                                    value={newTicket.subject}
                                    onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Category</label>
                                    <select
                                        className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                        value={newTicket.category}
                                        onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}
                                    >
                                        <option>General</option>
                                        <option>Technical</option>
                                        <option>HR</option>
                                        <option>Access</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Priority</label>
                                    <select
                                        className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                        value={newTicket.priority}
                                        onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
                                    >
                                        <option>Low</option>
                                        <option>Medium</option>
                                        <option>High</option>
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Description</label>
                                <textarea
                                    className="min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                    placeholder="Detailed description..."
                                    value={newTicket.description}
                                    onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })}
                                />
                            </div>
                            <Button className="w-full" onClick={handleCreateTicket}>Submit Ticket</Button>
                        </div>
                    </DialogContent>
                </Dialog>
            </div>

            <div className="flex gap-6 h-[calc(100vh-200px)]">
                {/* Left: Ticket List */}
                <div className="w-1/3 flex flex-col gap-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search tickets..."
                            className="pl-9"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <Tabs defaultValue="all" onValueChange={setActiveTab} className="w-full">
                        <TabsList className="w-full grid grid-cols-3">
                            <TabsTrigger value="all">All</TabsTrigger>
                            <TabsTrigger value="my">My Tickets</TabsTrigger>
                            <TabsTrigger value="assigned">Assigned</TabsTrigger>
                        </TabsList>
                    </Tabs>

                    <ScrollArea className="flex-1 pr-4">
                        <div className="space-y-3">
                            {filteredTickets.map((ticket) => (
                                <Card
                                    key={ticket._id}
                                    className={`p-4 cursor-pointer transition-all hover:bg-violet-500/5 border-l-4 ${selectedTicket?._id === ticket._id ? 'border-l-violet-600 bg-violet-500/10' : 'border-l-transparent'
                                        }`}
                                    onClick={() => setSelectedTicket(ticket)}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <Badge variant="outline" className="font-mono text-xs">
                                            #{ticket.ticketNumber}
                                        </Badge>
                                        <span className={`text-xs px-2 py-0.5 rounded-full ${PRIORITY_COLORS[ticket.priority]}`}>
                                            {ticket.priority}
                                        </span>
                                    </div>
                                    <h3 className="font-semibold text-sm truncate">{ticket.subject}</h3>
                                    <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                                        <div className={`w-2 h-2 rounded-full ${STATUS_COLORS[ticket.status]}`} />
                                        <span>{ticket.status}</span>
                                        <span className="ml-auto flex items-center gap-1">
                                            <MessageSquare size={12} /> {ticket.comments?.length || 0}
                                        </span>
                                    </div>
                                </Card>
                            ))}
                            {filteredTickets.length === 0 && !isLoading && (
                                <div className="text-center py-8 text-muted-foreground">
                                    <LifeBuoy className="mx-auto mb-2 opacity-50" size={32} />
                                    <p>No tickets found</p>
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                </div>

                {/* Right: Ticket Detail */}
                <div className="flex-1">
                    {selectedTicket ? (
                        <Card className="h-full flex flex-col">
                            {/* Header */}
                            <div className="p-6 border-b">
                                <div className="flex justify-between items-start mb-4">
                                    <div>
                                        <div className="flex items-center gap-3 mb-2">
                                            <h2 className="text-2xl font-bold">{selectedTicket.subject}</h2>
                                            <Badge variant="outline">#{selectedTicket.ticketNumber}</Badge>
                                        </div>
                                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                            <span className="flex items-center gap-1">
                                                <User size={14} /> {selectedTicket.requester?.name || 'Unknown'}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Clock size={14} /> {new Date(selectedTicket.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {['Open', 'In Progress', 'Resolved', 'Closed'].map((status) => (
                                            <button
                                                key={status}
                                                onClick={() => handleStatusUpdate(selectedTicket._id, status)}
                                                className={`h-2 w-8 rounded-full transition-all ${selectedTicket.status === status
                                                    ? STATUS_COLORS[status]
                                                    : 'bg-muted hover:bg-slate-700'
                                                    }`}
                                                title={`Mark as ${status}`}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <div className="flex gap-2 mb-4">
                                    <Badge className={STATUS_COLORS[selectedTicket.status]}>{selectedTicket.status}</Badge>
                                    <Badge variant="secondary">{selectedTicket.category}</Badge>
                                </div>
                                <p className="text-sm leading-relaxed p-4 bg-muted/50 rounded-lg">
                                    {selectedTicket.description}
                                </p>
                            </div>

                            {/* Comments/History */}
                            <ScrollArea className="flex-1 p-6">
                                <div className="space-y-6">
                                    {selectedTicket.history?.map((event, idx) => (
                                        <div key={idx} className="flex gap-4 opacity-70">
                                            <div className="mt-1">
                                                <AlertCircle size={16} className="text-muted-foreground" />
                                            </div>
                                            <div>
                                                <p className="text-xs font-semibold">{event.action}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    by {event.performedBy?.name || 'User'} • {new Date(event.timestamp).toLocaleString()}
                                                </p>
                                            </div>
                                        </div>
                                    ))}

                                    <div className="border-t my-4 py-4"></div>

                                    {selectedTicket.comments?.map((comment, idx) => (
                                        <div key={idx} className="flex gap-4">
                                            <div className="w-8 h-8 rounded-full bg-violet-600/20 flex items-center justify-center text-xs font-bold text-violet-500">
                                                {comment.author?.name?.[0] || 'U'}
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-sm">{comment.author?.name || 'User'}</span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {new Date(comment.createdAt).toLocaleString()}
                                                    </span>
                                                </div>
                                                <p className="text-sm bg-muted/30 p-3 rounded-lg rounded-tl-none">
                                                    {comment.content}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>

                            {/* Input */}
                            <div className="p-4 border-t bg-muted/20">
                                <div className="flex gap-3">
                                    <Input
                                        placeholder="Type a reply..."
                                        value={comment}
                                        onChange={(e) => setComment(e.target.value)}
                                        onKeyPress={(e) => e.key === 'Enter' && handleAddComment()}
                                    />
                                    <Button onClick={handleAddComment}>
                                        <Send size={16} />
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50">
                            <LifeBuoy size={64} className="mb-4" />
                            <p className="text-lg font-medium">Select a ticket to view details</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

// Import missing icons
import { Send } from "lucide-react";

export default isAuth(HelpDeskPage, ["admin", "super", "super developer"]);
