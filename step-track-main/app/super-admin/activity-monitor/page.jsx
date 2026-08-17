"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { GetCall } from "@/app/assets/apicall";
import { useSelector } from 'react-redux';
import {
    Card,
    CardBody,
    CardHeader,
    Avatar,
    Chip,
    Spinner,
    Input,
    Select,
    SelectItem,
    Tooltip,
} from "@heroui/react";
import {
    MdCircle,
    MdRefresh,
    MdPeople,
    MdTimeline,
    MdSearch,
    MdHistory,
    MdLogin,
    MdLogout,
    MdWifiTethering,
    MdComputer,
    MdPhoneAndroid,
} from "react-icons/md";
import moment from 'moment';

// Status indicator component
const StatusBadge = ({ status }) => {
    const config = {
        online: { color: 'success', label: 'Online', icon: '🟢' },
        away: { color: 'warning', label: 'Away', icon: '🟡' },
        offline: { color: 'default', label: 'Offline', icon: '⚫' }
    };
    const { color, label, icon } = config[status] || config.offline;

    return (
        <Chip size="sm" color={color} variant="flat" startContent={<span>{icon}</span>}>
            {label}
        </Chip>
    );
};

// ✅ Enhanced clickable stats card component
const StatCard = ({ icon: Icon, label, value, color, isActive, onClick, filterKey }) => (
    <Card
        className={`backdrop-blur-xl border transition-all duration-300 cursor-pointer hover:scale-105 ${isActive
            ? 'bg-white/15 border-white/40 ring-2 ring-white/30 shadow-lg'
            : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
        isPressable
        onPress={() => onClick(filterKey)}
    >
        <CardBody className="p-4 flex items-center gap-4">
            <div className={`p-3 rounded-xl ${color} ${isActive ? 'bg-opacity-40' : 'bg-opacity-20'}`}>
                <Icon className={`w-6 h-6 ${color.replace('bg-', 'text-')}`} />
            </div>
            <div>
                <p className="text-2xl font-bold text-white">{value}</p>
                <p className="text-xs text-gray-400">{label}</p>
            </div>
        </CardBody>
    </Card>
);

// ✅ Device icon component
const DeviceIcon = ({ device, className = "w-4 h-4" }) => {
    if (device === 'mobile') {
        return <MdPhoneAndroid className={`${className} text-green-400`} />;
    }
    return <MdComputer className={`${className} text-blue-400`} />;
};

export default function ActivityMonitorPage() {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({ online: 0, away: 0, offline: 0, total: 0, todayLogins: 0 });
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [activityHistory, setActivityHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [lastRefresh, setLastRefresh] = useState(null);

    // ✅ Handle stat card click
    const handleCardClick = (filterKey) => {
        setStatusFilter(prev => prev === filterKey ? 'all' : filterKey);
    };

    // Fetch presence stats
    const fetchStats = useCallback(async () => {
        if (!user?.token) return;

        try {
            const res = await GetCall('presence/stats', {}, user.token);
            if (res?.data?.stats) {
                setStats(res.data.stats);
                setUsers(res.data.users);
                setLastRefresh(new Date());
            }
        } catch (error) {
            console.error("Error fetching stats:", error);
        } finally {
            setLoading(false);
        }
    }, [user?.token]);

    // Fetch user activity history
    const fetchActivityHistory = useCallback(async (userId) => {
        if (!user?.token || !userId) return;

        setHistoryLoading(true);
        try {
            const res = await GetCall(`presence/history/${userId}`, {}, user.token);
            if (res.status === 200) {
                setActivityHistory(res.data.activities);
            }
        } catch (error) {
            console.error('Failed to fetch activity history:', error);
        } finally {
            setHistoryLoading(false);
        }
    }, [user?.token]);

    // Initial load and auto-refresh
    useEffect(() => {
        fetchStats();
        const interval = setInterval(fetchStats, 30000); // Refresh every 30 seconds
        return () => clearInterval(interval);
    }, [fetchStats]);

    // Fetch history when user selected
    useEffect(() => {
        if (selectedUser) {
            fetchActivityHistory(selectedUser._id);
        }
    }, [selectedUser, fetchActivityHistory]);

    // Filter users
    const filteredUsers = users.filter(u => {
        const matchesSearch = !searchQuery ||
            u.firstName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            u.lastName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            u.email?.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'all' || u.presenceStatus === statusFilter;
        return matchesSearch && matchesStatus;
    });

    // Get action icon
    const getActionIcon = (action) => {
        switch (action) {
            case 'login': return <MdLogin className="text-green-500" />;
            case 'logout': return <MdLogout className="text-red-500" />;
            case 'status_online': return <MdCircle className="text-green-500" />;
            case 'status_away': return <MdCircle className="text-yellow-500" />;
            case 'status_offline': return <MdCircle className="text-gray-500" />;
            default: return <MdWifiTethering className="text-blue-500" />;
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div className="space-y-6 p-4">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                        <MdPeople className="text-blue-500" />
                        Activity Monitor
                    </h1>
                    <p className="text-gray-400 text-sm">
                        Real-time employee presence and activity tracking
                    </p>
                </div>
                <div className="flex items-center gap-2 text-gray-400 text-sm">
                    <span>Last updated: {lastRefresh ? moment(lastRefresh).format('HH:mm:ss') : '-'}</span>
                    <button onClick={fetchStats} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <MdRefresh className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* ✅ Clickable Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <StatCard
                    icon={MdCircle}
                    label="Online Now"
                    value={stats.online}
                    color="bg-green-500"
                    isActive={statusFilter === 'online'}
                    onClick={handleCardClick}
                    filterKey="online"
                />
                <StatCard
                    icon={MdCircle}
                    label="Away"
                    value={stats.away}
                    color="bg-yellow-500"
                    isActive={statusFilter === 'away'}
                    onClick={handleCardClick}
                    filterKey="away"
                />
                <StatCard
                    icon={MdCircle}
                    label="Offline"
                    value={stats.offline}
                    color="bg-gray-500"
                    isActive={statusFilter === 'offline'}
                    onClick={handleCardClick}
                    filterKey="offline"
                />
                <StatCard
                    icon={MdPeople}
                    label="Total Users"
                    value={stats.total}
                    color="bg-blue-500"
                    isActive={statusFilter === 'all'}
                    onClick={handleCardClick}
                    filterKey="all"
                />
                <StatCard
                    icon={MdLogin}
                    label="Today's Logins"
                    value={stats.todayLogins}
                    color="bg-purple-500"
                    isActive={false}
                    onClick={() => { }}
                    filterKey=""
                />
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Users List */}
                <Card className="lg:col-span-2 backdrop-blur-xl bg-white/5 border border-white/10">
                    <CardHeader className="flex flex-col gap-4 p-4">
                        <div className="flex justify-between items-center w-full">
                            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                                <MdPeople />
                                Team Members
                            </h2>
                            <Chip size="sm" color="primary" variant="flat">{filteredUsers.length} users</Chip>
                        </div>
                        <div className="flex gap-2 w-full">
                            <Input
                                placeholder="Search users..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                startContent={<MdSearch className="text-gray-400" />}
                                className="flex-1"
                                size="sm"
                                aria-label="Search users"
                            />
                            <Select
                                placeholder="Status"
                                selectedKeys={[statusFilter]}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="w-32"
                                size="sm"
                                aria-label="Filter by status"
                            >
                                <SelectItem key="all">All</SelectItem>
                                <SelectItem key="online">Online</SelectItem>
                                <SelectItem key="away">Away</SelectItem>
                                <SelectItem key="offline">Offline</SelectItem>
                            </Select>
                        </div>
                    </CardHeader>
                    <CardBody className="p-0">
                        <div className="max-h-[400px] overflow-y-auto">
                            {filteredUsers.length === 0 ? (
                                <div className="p-6 text-center text-gray-400">
                                    No users found
                                </div>
                            ) : (
                                filteredUsers.map((u) => (
                                    <div
                                        key={u._id}
                                        onClick={() => setSelectedUser(u)}
                                        className={`flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition-colors border-b border-white/5 ${selectedUser?._id === u._id ? 'bg-white/10' : ''}`}
                                    >
                                        <Avatar
                                            name={u.initials}
                                            style={{ backgroundColor: u.color }}
                                            className="text-white font-bold"
                                            size="sm"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-white font-medium truncate">{u.firstName} {u.lastName}</p>
                                            <p className="text-gray-400 text-xs truncate">{u.designation || u.department}</p>
                                        </div>
                                        <StatusBadge status={u.presenceStatus} />
                                    </div>
                                ))
                            )}
                        </div>
                    </CardBody>
                </Card>

                {/* Activity History */}
                <Card className="backdrop-blur-xl bg-white/5 border border-white/10">
                    <CardHeader className="p-4">
                        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                            <MdTimeline />
                            Activity History
                        </h2>
                    </CardHeader>
                    <CardBody className="p-0">
                        {!selectedUser ? (
                            <div className="p-6 text-center text-gray-400">
                                <MdHistory className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p>Select a user to view activity</p>
                            </div>
                        ) : historyLoading ? (
                            <div className="flex justify-center p-6">
                                <Spinner size="sm" />
                            </div>
                        ) : (
                            <div className="max-h-[400px] overflow-y-auto">
                                <div className="px-4 py-2 border-b border-white/10 bg-white/5">
                                    <p className="text-white font-medium">{selectedUser.firstName} {selectedUser.lastName}</p>
                                    <p className="text-gray-400 text-xs">Last seen: {selectedUser.lastSeenAt ? moment(selectedUser.lastSeenAt).fromNow() : 'Never'}</p>
                                </div>
                                {activityHistory.length === 0 ? (
                                    <div className="p-4 text-center text-gray-400 text-sm">
                                        No activity recorded
                                    </div>
                                ) : (
                                    activityHistory.map((activity, index) => (
                                        <div key={activity._id || index} className="flex items-start gap-3 p-3 border-b border-white/5">
                                            <div className="p-2 rounded-lg bg-white/5">
                                                {getActionIcon(activity.action)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-white text-sm capitalize">
                                                        {activity.action?.replace('_', ' ')}
                                                    </p>
                                                    {/* ✅ Device & IP info */}
                                                    {activity.metadata?.device && (
                                                        <Tooltip content={activity.metadata.device === 'mobile' ? 'Mobile Device' : 'Desktop'}>
                                                            <span><DeviceIcon device={activity.metadata.device} /></span>
                                                        </Tooltip>
                                                    )}
                                                </div>
                                                <p className="text-gray-400 text-xs">
                                                    {moment(activity.timestamp).format('MMM DD, HH:mm:ss')}
                                                </p>
                                                {/* ✅ Show IP address */}
                                                {activity.metadata?.ip && (
                                                    <Tooltip content="Machine IP Address">
                                                        <p className="text-gray-500 text-xs flex items-center gap-1 mt-1">
                                                            <MdComputer className="w-3 h-3" />
                                                            {activity.metadata.ip}
                                                        </p>
                                                    </Tooltip>
                                                )}
                                            </div>
                                            {activity.fromStatus && activity.toStatus && (
                                                <div className="flex flex-col items-end gap-1 text-xs">
                                                    <StatusBadge status={activity.fromStatus} />
                                                    <span className="text-gray-400">↓</span>
                                                    <StatusBadge status={activity.toStatus} />
                                                </div>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>
        </div>
    );
}
