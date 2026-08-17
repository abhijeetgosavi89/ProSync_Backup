"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { GetCall, DeleteCall } from "@/app/assets/apicall";
import { useSelector } from 'react-redux';
import {
    Card,
    CardBody,
    CardHeader,
    Avatar,
    Chip,
    Spinner,
    Input,
    Button,
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Tooltip,
    useDisclosure,
} from "@heroui/react";
import {
    MdSecurity,
    MdRefresh,
    MdDevices,
    MdSearch,
    MdWarning,
    MdComputer,
    MdPhoneAndroid,
    MdTablet,
    MdLogout,
    MdLocationOn,
    MdAccessTime,
    MdBlock,
} from "react-icons/md";
import moment from 'moment';
import { toast } from 'sonner';

// Stats Card component
const StatCard = ({ icon: Icon, label, value, color, warning }) => (
    <Card className={`backdrop-blur-xl bg-white/5 border border-white/10 ${warning ? 'border-red-500/50' : ''}`}>
        <CardBody className="p-4 flex items-center gap-4">
            <div className={`p-3 rounded-xl ${color} bg-opacity-20`}>
                <Icon className={`w-6 h-6 ${color.replace('bg-', 'text-')}`} />
            </div>
            <div>
                <p className="text-2xl font-bold text-white">{value}</p>
                <p className="text-xs text-gray-400">{label}</p>
            </div>
        </CardBody>
    </Card>
);

// Device Icon component
const DeviceIcon = ({ device, className = "w-5 h-5" }) => {
    switch (device?.toLowerCase()) {
        case 'mobile': return <MdPhoneAndroid className={`${className} text-green-400`} />;
        case 'tablet': return <MdTablet className={`${className} text-purple-400`} />;
        default: return <MdComputer className={`${className} text-blue-400`} />;
    }
};

export default function SessionsPage() {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState([]);
    const [stats, setStats] = useState({ activeSessions: 0, suspiciousLogins: 0, todayLogins: 0, uniqueUsersToday: 0 });
    const [suspiciousSessions, setSuspiciousSessions] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [lastRefresh, setLastRefresh] = useState(null);
    const [revokeLoading, setRevokeLoading] = useState(null);

    // Modal state
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [selectedSession, setSelectedSession] = useState(null);

    // Fetch all sessions
    const fetchSessions = useCallback(async () => {
        if (!user?.token) return;

        try {
            setLoading(true);
            const [sessionsRes, statsRes, suspiciousRes] = await Promise.all([
                GetCall('api/sessions', {}, user.token),
                GetCall('api/sessions/stats', {}, user.token),
                GetCall('api/sessions/suspicious', {}, user.token)
            ]);

            if (sessionsRes.status === 200) {
                setSessions(sessionsRes.data.sessions || []);
            }
            if (statsRes.status === 200) {
                setStats(statsRes.data.stats || {});
            }
            if (suspiciousRes.status === 200) {
                setSuspiciousSessions(suspiciousRes.data.sessions || []);
            }
            setLastRefresh(new Date());
        } catch (error) {
            console.error('Failed to fetch sessions:', error);
            toast.error('Failed to load sessions');
        } finally {
            setLoading(false);
        }
    }, [user?.token]);

    // Initial load and auto-refresh
    useEffect(() => {
        fetchSessions();
        const interval = setInterval(fetchSessions, 30000);
        return () => clearInterval(interval);
    }, [fetchSessions]);

    // Revoke session
    const handleRevoke = async (sessionId) => {
        if (!user?.token || !sessionId) return;

        try {
            setRevokeLoading(sessionId);
            const res = await DeleteCall(`api/sessions/${sessionId}`, {}, user.token);

            if (res.status === 200) {
                toast.success('Session revoked successfully');
                fetchSessions();
            } else {
                toast.error(res.data?.error || 'Failed to revoke session');
            }
        } catch (error) {
            console.error('Failed to revoke session:', error);
            toast.error('Failed to revoke session');
        } finally {
            setRevokeLoading(null);
            onClose();
        }
    };

    // Revoke all sessions for a user
    const handleRevokeAllUser = async (userId) => {
        if (!user?.token || !userId) return;

        try {
            setRevokeLoading(userId);
            const res = await DeleteCall(`api/sessions/user/${userId}`, {}, user.token);

            if (res.status === 200) {
                toast.success(`${res.data?.revokedCount || 0} sessions revoked`);
                fetchSessions();
            } else {
                toast.error(res.data?.error || 'Failed to revoke sessions');
            }
        } catch (error) {
            console.error('Failed to revoke sessions:', error);
            toast.error('Failed to revoke sessions');
        } finally {
            setRevokeLoading(null);
        }
    };

    // Open confirm modal
    const openRevokeModal = (session) => {
        setSelectedSession(session);
        onOpen();
    };

    // Filter sessions
    const filteredSessions = sessions.filter(s => {
        if (!searchQuery) return true;
        const query = searchQuery.toLowerCase();
        const userName = `${s.userId?.firstName || ''} ${s.userId?.lastName || ''}`.toLowerCase();
        return userName.includes(query) ||
            s.userId?.email?.toLowerCase().includes(query) ||
            s.ipAddress?.includes(query);
    });

    if (loading && sessions.length === 0) {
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
                        <MdSecurity className="text-blue-500" />
                        Session Management
                    </h1>
                    <p className="text-gray-400 text-sm">
                        View and manage active user sessions across all devices
                    </p>
                </div>
                <div className="flex items-center gap-2 text-gray-400 text-sm">
                    <span>Last updated: {lastRefresh ? moment(lastRefresh).format('HH:mm:ss') : '-'}</span>
                    <button onClick={fetchSessions} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <MdRefresh className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard
                    icon={MdDevices}
                    label="Active Sessions"
                    value={stats.activeSessions}
                    color="bg-green-500"
                />
                <StatCard
                    icon={MdWarning}
                    label="Suspicious Logins"
                    value={stats.suspiciousLogins}
                    color="bg-red-500"
                    warning={stats.suspiciousLogins > 0}
                />
                <StatCard
                    icon={MdAccessTime}
                    label="Today's Logins"
                    value={stats.todayLogins}
                    color="bg-blue-500"
                />
                <StatCard
                    icon={MdDevices}
                    label="Unique Users Today"
                    value={stats.uniqueUsersToday}
                    color="bg-purple-500"
                />
            </div>

            {/* Suspicious Logins Alert */}
            {suspiciousSessions.length > 0 && (
                <Card className="backdrop-blur-xl bg-red-500/10 border border-red-500/30">
                    <CardHeader className="p-4">
                        <div className="flex items-center gap-2 text-red-400">
                            <MdWarning className="w-6 h-6" />
                            <span className="font-semibold">Suspicious Login Alerts ({suspiciousSessions.length})</span>
                        </div>
                    </CardHeader>
                    <CardBody className="pt-0 p-4">
                        <div className="space-y-2">
                            {suspiciousSessions.slice(0, 5).map((session) => (
                                <div key={session._id} className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                                    <div className="flex items-center gap-3">
                                        <Avatar
                                            name={session.userId?.initials || '?'}
                                            size="sm"
                                            className="text-white font-bold"
                                        />
                                        <div>
                                            <p className="text-white text-sm">
                                                {session.userId?.firstName} {session.userId?.lastName}
                                            </p>
                                            <p className="text-red-300 text-xs">{session.suspiciousReason}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-gray-400 text-xs">{session.ipAddress}</span>
                                        <Button
                                            size="sm"
                                            color="danger"
                                            variant="flat"
                                            startContent={<MdBlock />}
                                            onPress={() => openRevokeModal(session)}
                                        >
                                            Revoke
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* Sessions Table */}
            <Card className="backdrop-blur-xl bg-white/5 border border-white/10">
                <CardHeader className="flex flex-col gap-4 p-4">
                    <div className="flex justify-between items-center w-full">
                        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                            <MdDevices />
                            Active Sessions
                        </h2>
                        <Chip size="sm" color="primary" variant="flat">{filteredSessions.length} sessions</Chip>
                    </div>
                    <Input
                        placeholder="Search by user, email, or IP..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        startContent={<MdSearch className="text-gray-400" />}
                        className="w-full md:w-64"
                        size="sm"
                        aria-label="Search sessions"
                    />
                </CardHeader>
                <CardBody className="p-0 overflow-x-auto">
                    <Table
                        aria-label="Sessions table"
                        removeWrapper
                        className="min-w-full"
                    >
                        <TableHeader>
                            <TableColumn>USER</TableColumn>
                            <TableColumn>DEVICE</TableColumn>
                            <TableColumn>IP ADDRESS</TableColumn>
                            <TableColumn>LOCATION</TableColumn>
                            <TableColumn>LOGIN TIME</TableColumn>
                            <TableColumn>LAST ACTIVITY</TableColumn>
                            <TableColumn>ACTIONS</TableColumn>
                        </TableHeader>
                        <TableBody emptyContent="No active sessions found">
                            {filteredSessions.map((session) => (
                                <TableRow key={session._id} className={session.isSuspicious ? 'bg-red-500/10' : ''}>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Avatar
                                                name={session.userId?.initials || '?'}
                                                size="sm"
                                                className="text-white font-bold text-xs"
                                                style={{ backgroundColor: session.userId?.color }}
                                            />
                                            <div>
                                                <p className="text-white text-sm font-medium">
                                                    {session.userId?.firstName} {session.userId?.lastName}
                                                </p>
                                                <p className="text-gray-400 text-xs">{session.userId?.email}</p>
                                            </div>
                                            {session.isSuspicious && (
                                                <Tooltip content={session.suspiciousReason}>
                                                    <MdWarning className="text-red-400 w-4 h-4" />
                                                </Tooltip>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <DeviceIcon device={session.deviceInfo?.device} />
                                            <div>
                                                <p className="text-white text-sm">{session.deviceInfo?.browser || 'Unknown'}</p>
                                                <p className="text-gray-400 text-xs">{session.deviceInfo?.os || 'Unknown OS'}</p>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-gray-300 text-sm font-mono">{session.ipAddress}</span>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1 text-gray-400">
                                            <MdLocationOn className="w-4 h-4" />
                                            <span className="text-sm">
                                                {session.location?.city || session.location?.country || 'Unknown'}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Tooltip content={moment(session.loginTime).format('YYYY-MM-DD HH:mm:ss')}>
                                            <span className="text-gray-300 text-sm">
                                                {moment(session.loginTime).fromNow()}
                                            </span>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                        <Tooltip content={moment(session.lastActivityAt).format('YYYY-MM-DD HH:mm:ss')}>
                                            <span className="text-gray-300 text-sm">
                                                {moment(session.lastActivityAt).fromNow()}
                                            </span>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Tooltip content="Revoke this session">
                                                <Button
                                                    size="sm"
                                                    color="danger"
                                                    variant="light"
                                                    isIconOnly
                                                    isLoading={revokeLoading === session._id}
                                                    onPress={() => openRevokeModal(session)}
                                                >
                                                    <MdLogout className="w-4 h-4" />
                                                </Button>
                                            </Tooltip>
                                            <Tooltip content="Revoke all user sessions">
                                                <Button
                                                    size="sm"
                                                    color="warning"
                                                    variant="light"
                                                    isIconOnly
                                                    isLoading={revokeLoading === session.userId?._id}
                                                    onPress={() => handleRevokeAllUser(session.userId?._id)}
                                                >
                                                    <MdBlock className="w-4 h-4" />
                                                </Button>
                                            </Tooltip>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardBody>
            </Card>

            {/* Revoke Confirmation Modal */}
            <Modal isOpen={isOpen} onClose={onClose} backdrop="blur">
                <ModalContent className="bg-gray-900 border border-white/10">
                    <ModalHeader className="text-white">Confirm Session Revocation</ModalHeader>
                    <ModalBody>
                        <p className="text-gray-300">
                            Are you sure you want to revoke this session for{' '}
                            <span className="font-semibold text-white">
                                {selectedSession?.userId?.firstName} {selectedSession?.userId?.lastName}
                            </span>?
                        </p>
                        <p className="text-gray-400 text-sm mt-2">
                            This will log the user out from this device. They will need to log in again.
                        </p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onClose}>Cancel</Button>
                        <Button
                            color="danger"
                            onPress={() => handleRevoke(selectedSession?._id)}
                            isLoading={revokeLoading === selectedSession?._id}
                        >
                            Revoke Session
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
