import React, { useEffect, useState } from 'react';
import { 
  LayoutDashboard, Users, Package, FileText, Building2, AlertCircle, 
  BarChart3, Settings, LogOut, Search, Bell, User, Menu, X, Edit, 
  Trash2, Filter, MapPin, Calendar, Clock, Phone, Mail, CheckCircle,
  TrendingUp, Activity, AlertTriangle, Plus, Download, Upload, MessageSquare, Heart
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { adminApi } from '../services/api';
import { useAuth } from '../auth/AuthContext';

type AdminScreen = 'dashboard' | 'donors' | 'inventory' | 'requests' | 'appointments' | 'hospitals' | 'emergencyNews' | 'reports' | 'settings' | 'notifications' | 'profile' | 'communication';

interface EmergencyAlert {
  id: string;
  title: string;
  description: string;
  location: string;
  bloodGroup: string;
  unitsNeeded: number;
  dateTime: string;
  status: 'active' | 'resolved' | 'pending';
  priority: 'critical' | 'high' | 'medium';
}

interface AdminDonor {
  id: string;
  name: string;
  email: string;
  phone: string;
  bloodGroup: string;
  lastDonation: string;
  totalDonations: number;
  status: 'active' | 'inactive' | 'suspended';
  location: string;
  isAvailable: boolean;
}

interface BloodInventory {
  bloodGroup: string;
  unitsAvailable: number;
  unitsReserved: number;
  status: 'critical' | 'low' | 'good' | 'optimal';
  lastUpdated: string;
}

interface AdminRequest {
  id: string;
  patientName: string;
  bloodGroup: string;
  unitsNeeded: number;
  hospital: string;
  requestDate: string;
  urgency: string;
  status: string;
  contactPhone: string;
}

interface AdminHospital {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
  email: string | null;
  status: 'active' | 'inactive';
  verified: boolean;
}

interface AdminPanelProps {
  onLogout: () => void;
}

interface AdminNotification {
  id: string;
  type: 'emergency' | 'donor' | 'inventory' | 'request' | 'system';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actionText?: string;
  actionScreen?: AdminScreen;
}

interface AdminCommunicationPost {
  id: string;
  author: string;
  organization: string;
  organizationType: 'blood-bank' | 'hospital';
  title: string;
  content: string;
  category: 'inventory-update' | 'urgent-need' | 'surplus' | 'general';
  bloodGroup?: string;
  unitsAvailable?: number;
  unitsNeeded?: number;
  timestamp: string;
  likes: number;
  replies: number;
  liked: boolean;
  priority: 'normal' | 'high' | 'critical';
}

export function AdminPanel({ onLogout }: AdminPanelProps) {
  const { user } = useAuth();
  const [activeScreen, setActiveScreen] = useState<AdminScreen>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [dashboardData, setDashboardData] = useState<{
    totalUsers: number;
    totalDonors: number;
    openRequests: number;
    upcomingAppointments: number;
  } | null>(null);
  const [users, setUsers] = useState<Array<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    role: 'USER' | 'DONOR' | 'RECIPIENT';
    isActive: boolean;
    createdAt: string;
  }>>([]);
  const [donors, setDonors] = useState<AdminDonor[]>([]);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [appointmentRequests, setAppointmentRequests] = useState<Array<{
    id: number;
    scheduledAt: string;
    status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
    donorName: string;
    donorEmail: string;
    donorPhone: string | null;
    hospitalName: string;
    city: string;
  }>>([]);
  const [hospitals, setHospitals] = useState<AdminHospital[]>([]);
  const [adminDataBusy, setAdminDataBusy] = useState(true);
  const [adminError, setAdminError] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [hospitalFormOpen, setHospitalFormOpen] = useState(false);
  const [hospitalForm, setHospitalForm] = useState({
    name: '', address: '', city: '', state: '', phone: '', email: ''
  });
  const [hospitalSaving, setHospitalSaving] = useState(false);
  
  // Notification Settings
  const [notificationSettings, setNotificationSettings] = useState({
    emergencyAlerts: true,
    donorRegistration: true,
    lowInventory: true,
    newRequests: true,
    systemUpdates: true
  });

  const notifications: AdminNotification[] = [];
  const emergencyImages: string[] = [];

  // Filter notifications based on settings
  const filteredNotifications = notifications.filter(notif => {
    if (notif.type === 'emergency' && !notificationSettings.emergencyAlerts) return false;
    if (notif.type === 'donor' && !notificationSettings.donorRegistration) return false;
    if (notif.type === 'inventory' && !notificationSettings.lowInventory) return false;
    if (notif.type === 'request' && !notificationSettings.newRequests) return false;
    if (notif.type === 'system' && !notificationSettings.systemUpdates) return false;
    return true;
  });

  const unreadCount = filteredNotifications.filter(n => !n.read).length;

  // Admin Profile Data
  const adminProfile = {
    name: user?.name || 'Administrator',
    email: user?.email || 'Not available',
    phone: user?.phone || 'Not provided',
    organization: 'Not configured',
    organizationType: 'not configured',
    location: 'Not configured',
    designation: 'Administrator',
    joinedDate: 'Not available'
  };

  // Admin Communication Posts
  const [communicationPosts, setCommunicationPosts] = useState<AdminCommunicationPost[]>([
    {
      id: '1',
      author: 'Dr. Anjali Mehta',
      organization: 'Lilavati Hospital Blood Bank',
      organizationType: 'hospital',
      title: 'Urgent: O- Blood Critical Shortage',
      content: 'We are facing critical shortage of O- blood units. Only 5 units remaining. Multiple surgeries scheduled for tomorrow. Any blood banks in Mumbai area that can help?',
      category: 'urgent-need',
      bloodGroup: 'O-',
      unitsNeeded: 15,
      timestamp: '30 mins ago',
      likes: 8,
      replies: 5,
      liked: false,
      priority: 'critical'
    },
    {
      id: '2',
      author: 'Suresh Patil',
      organization: 'Pune City Blood Bank',
      organizationType: 'blood-bank',
      title: 'Surplus A+ and B+ Available',
      content: 'We have surplus inventory of A+ (25 units) and B+ (20 units) blood available. Valid for next 2 weeks. Nearby hospitals can coordinate for pickup.',
      category: 'surplus',
      bloodGroup: 'A+, B+',
      unitsAvailable: 45,
      timestamp: '2 hours ago',
      likes: 12,
      replies: 3,
      liked: true,
      priority: 'normal'
    },
    {
      id: '3',
      author: 'Dr. Priya Sharma',
      organization: 'Sahyadri Hospital',
      organizationType: 'hospital',
      title: 'AB- Required for Thalassemia Camp',
      content: 'Planning a thalassemia blood transfusion camp next week. Need approximately 8-10 units of AB- blood. Can any blood banks in Pune help with this requirement?',
      category: 'inventory-update',
      bloodGroup: 'AB-',
      unitsNeeded: 10,
      timestamp: '5 hours ago',
      likes: 6,
      replies: 2,
      liked: false,
      priority: 'high'
    },
    {
      id: '4',
      author: 'Manoj Deshmukh',
      organization: 'Mumbai Central Blood Center',
      organizationType: 'blood-bank',
      title: 'Monthly Inventory Report - March',
      content: 'Sharing our March inventory summary. Total collections: 450 units. High demand for O+ and A+ this month. Recommend coordinated donation drives.',
      category: 'general',
      timestamp: '1 day ago',
      likes: 15,
      replies: 7,
      liked: false,
      priority: 'normal'
    },
    {
      id: '5',
      author: 'Dr. Kavita Singh',
      organization: 'KEM Hospital Blood Bank',
      organizationType: 'hospital',
      title: 'Emergency Stock Coordination',
      content: 'Setting up emergency blood stock coordination for upcoming festival season. Looking for partner blood banks to join the network for rapid response.',
      category: 'general',
      timestamp: '2 days ago',
      likes: 20,
      replies: 10,
      liked: true,
      priority: 'normal'
    }
  ]);

  useEffect(() => {
    let active = true;
    setAdminDataBusy(true);
    setAdminError('');
    Promise.all([
      adminApi.dashboard(),
      adminApi.requests(),
      adminApi.users(),
      adminApi.donors(),
      adminApi.hospitals(),
      adminApi.appointments()
    ]).then(([dashboard, requestResult, userResult, donorResult, hospitalResult, appointmentResult]) => {
      if (!active) return;
      setDashboardData(dashboard);
      setRequests(requestResult.requests.map((request) => ({
        id: String(request.id),
        patientName: request.patientName,
        bloodGroup: request.bloodGroup,
        unitsNeeded: request.unitsNeeded,
        hospital: request.hospitalName,
        requestDate: new Date(request.createdAt).toLocaleDateString(),
        urgency: request.urgency.toLowerCase(),
        status: request.status.toLowerCase(),
        contactPhone: request.contactPhone
      })));
      setUsers(userResult.users);
      setDonors(donorResult.donors.map((donor) => ({
        id: String(donor.id),
        name: donor.name,
        email: donor.email,
        phone: donor.phone || 'Not provided',
        bloodGroup: donor.bloodGroup,
        lastDonation: donor.lastDonation ? new Date(donor.lastDonation).toLocaleDateString() : 'Not recorded',
        totalDonations: Number(donor.totalDonations),
        status: donor.isActive ? 'active' : 'inactive',
        location: `${donor.city}, ${donor.state}`,
        isAvailable: donor.isAvailable
      })));
      setHospitals(hospitalResult.hospitals.map((hospital) => ({
        id: String(hospital.id),
        name: hospital.name,
        address: hospital.address,
        city: hospital.city,
        state: hospital.state,
        phone: hospital.phone,
        email: hospital.email,
        status: hospital.isActive ? 'active' : 'inactive',
        verified: hospital.isVerified
      })));
      setAppointmentRequests(appointmentResult.appointments);
    }).catch((error) => {
      if (active) setAdminError(error instanceof Error ? error.message : 'Could not load administrator data.');
    }).finally(() => {
      if (active) setAdminDataBusy(false);
    });
    return () => { active = false; };
  }, []);

  const updateRequestStatus = async (requestId: string, status: 'APPROVED' | 'FULFILLED' | 'REJECTED' | 'CANCELLED') => {
    setAdminError('');
    setAdminNotice('');
    try {
      await adminApi.updateRequestStatus(Number(requestId), status);
      setRequests((previous) => previous.map((request) =>
        request.id === requestId ? { ...request, status: status.toLowerCase() } : request
      ));
      setAdminNotice(`Request ${requestId} updated.`);
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Could not update request status.');
    }
  };

  const updateUserStatus = async (userId: number, isActive: boolean) => {
    setAdminError('');
    setAdminNotice('');
    try {
      await adminApi.updateUserStatus(userId, isActive);
      setUsers((previous) => previous.map((user) => user.id === userId ? { ...user, isActive } : user));
      setAdminNotice('User status updated.');
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Could not update user status.');
    }
  };

  const updateHospitalStatus = async (hospitalId: string, changes: { isVerified?: boolean; isActive?: boolean }) => {
    setAdminError('');
    setAdminNotice('');
    try {
      await adminApi.updateHospital(Number(hospitalId), changes);
      setHospitals((previous) => previous.map((hospital) => hospital.id === hospitalId ? {
        ...hospital,
        verified: changes.isVerified ?? hospital.verified,
        status: changes.isActive === undefined ? hospital.status : changes.isActive ? 'active' : 'inactive'
      } : hospital));
      setAdminNotice('Hospital status updated.');
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Could not update hospital status.');
    }
  };

  const updateAppointmentStatus = async (
    appointmentId: number,
    status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
  ) => {
    setAdminError('');
    setAdminNotice('');
    try {
      await adminApi.updateAppointmentStatus(appointmentId, status);
      setAppointmentRequests((previous) => previous.map((appointment) =>
        appointment.id === appointmentId ? { ...appointment, status } : appointment
      ));
      setAdminNotice(`Appointment ${appointmentId} updated.`);
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Could not update appointment status.');
    }
  };

  const createHospital = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHospitalSaving(true);
    setAdminError('');
    setAdminNotice('');
    try {
      const result = await adminApi.addHospital({
        name: hospitalForm.name,
        address: hospitalForm.address,
        city: hospitalForm.city,
        state: hospitalForm.state,
        phone: hospitalForm.phone || undefined,
        email: hospitalForm.email || undefined
      });
      setHospitals((previous) => [{
        id: String(result.id),
        name: hospitalForm.name,
        address: hospitalForm.address,
        city: hospitalForm.city,
        state: hospitalForm.state,
        phone: hospitalForm.phone || null,
        email: hospitalForm.email || null,
        status: 'active',
        verified: false
      }, ...previous]);
      setHospitalForm({ name: '', address: '', city: '', state: '', phone: '', email: '' });
      setHospitalFormOpen(false);
      setAdminNotice('Hospital added. Verify its details before making it available for appointments.');
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Could not add hospital.');
    } finally {
      setHospitalSaving(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority.toLowerCase()) {
      case 'critical': return 'bg-red-50 text-red-700 border border-red-200';
      case 'high': return 'bg-orange-50 text-orange-700 border border-orange-200';
      case 'medium': return 'bg-yellow-50 text-yellow-700 border border-yellow-200';
      default: return 'bg-gray-50 text-gray-700 border border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active': return 'bg-green-50 text-green-700 border border-green-200';
      case 'pending': return 'bg-yellow-50 text-yellow-700 border border-yellow-200';
      case 'approved': return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'resolved': return 'bg-gray-50 text-gray-700 border border-gray-200';
      case 'fulfilled': return 'bg-green-50 text-green-700 border border-green-200';
      case 'completed': return 'bg-green-50 text-green-700 border border-green-200';
      case 'cancelled': return 'bg-red-50 text-red-700 border border-red-200';
      case 'rejected': return 'bg-red-50 text-red-700 border border-red-200';
      case 'inactive': return 'bg-gray-50 text-gray-700 border border-gray-200';
      case 'critical': return 'bg-red-50 text-red-700 border border-red-200';
      case 'low': return 'bg-orange-50 text-orange-700 border border-orange-200';
      case 'good': return 'bg-green-50 text-green-700 border border-green-200';
      case 'optimal': return 'bg-blue-50 text-blue-700 border border-blue-200';
      default: return 'bg-gray-50 text-gray-700 border border-gray-200';
    }
  };

  const matchesSearch = (...values: Array<string | number | null | undefined>) => {
    const query = searchQuery.trim().toLowerCase();
    return !query || values.some((value) => String(value ?? '').toLowerCase().includes(query));
  };

  const menuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'donors', icon: Users, label: 'Donor Management' },
    { id: 'inventory', icon: Package, label: 'Blood Inventory' },
    { id: 'requests', icon: FileText, label: 'Requests Management' },
    { id: 'appointments', icon: Calendar, label: 'Appointments' },
    { id: 'hospitals', icon: Building2, label: 'Hospitals / Blood Banks' },
    { id: 'emergencyNews', icon: AlertCircle, label: 'Emergency News' },
    { id: 'communication', icon: MessageSquare, label: 'Admin Communication' },
    { id: 'reports', icon: BarChart3, label: 'Reports & Analytics' },
    { id: 'profile', icon: User, label: 'Profile' },
    { id: 'settings', icon: Settings, label: 'Settings' }
  ];

  const filteredAlerts: EmergencyAlert[] = [];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 z-40 shadow-sm">
        <div className="flex items-center justify-between h-full px-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 hover:bg-gray-100 rounded-lg"
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2">
              <div className="bg-red-500 rounded-full p-2">
                <Activity className="h-5 w-5 text-white" />
              </div>
              <h1 className="text-xl font-bold text-gray-800">BloodConnect Admin</h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Search Bar */}
            <div className="hidden md:flex items-center bg-gray-100 rounded-lg px-4 py-2 w-80">
              <Search className="h-4 w-4 text-gray-500 mr-2" />
              <input
                type="text"
                placeholder="Search donors, requests, alerts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent outline-none text-sm w-full"
              />
            </div>

            {/* Notifications */}
            <button 
              onClick={() => setActiveScreen('notifications')}
              className="relative p-2 hover:bg-gray-100 rounded-lg"
            >
              <Bell className="h-5 w-5 text-gray-600" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Profile Menu */}
            <div className="relative">
              <button
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="flex items-center gap-2 p-2 hover:bg-gray-100 rounded-lg"
              >
                <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
                  <User className="h-4 w-4 text-white" />
                </div>
                <span className="hidden md:block text-sm font-medium text-gray-700">Admin</span>
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-2">
                  <button
                    onClick={() => {
                      setActiveScreen('profile');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </button>
                  <button 
                    onClick={() => {
                      setActiveScreen('settings');
                      setShowProfileMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </button>
                  <hr className="my-2" />
                  <button
                    onClick={onLogout}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2 text-red-600"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        ></div>
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed left-0 top-16 bottom-0 w-64 bg-white border-r border-gray-200 z-30 transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 overflow-y-auto`}
      >
        <nav className="p-4 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveScreen(item.id as AdminScreen);
                  // Close sidebar on mobile after selection
                  if (window.innerWidth < 1024) {
                    setSidebarOpen(false);
                  }
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-red-50 text-red-600 font-medium'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-sm">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className={`pt-16 transition-all duration-300 ${sidebarOpen ? 'lg:pl-64' : 'pl-0'}`}>
        <div className="p-6">
          {adminDataBusy && <p role="status" className="mb-4 text-sm text-gray-600">Loading administrator data…</p>}
          {adminError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{adminError}</p>}
          {adminNotice && <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{adminNotice}</p>}

          {/* Dashboard View */}
          {activeScreen === 'dashboard' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-800">Dashboard Overview</h2>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-l-4 border-l-blue-500 bg-white">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600 font-medium">Total Donors</p>
                        <p className="text-3xl font-bold text-gray-900">{dashboardData?.totalDonors ?? '—'}</p>
                      </div>
                      <div className="bg-blue-100 p-3 rounded-lg">
                        <Users className="h-6 w-6 text-blue-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-l-4 border-l-green-500 bg-white">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600 font-medium">Registered Users</p>
                        <p className="text-3xl font-bold text-gray-900">{dashboardData?.totalUsers ?? '—'}</p>
                      </div>
                      <div className="bg-green-100 p-3 rounded-lg">
                        <Package className="h-6 w-6 text-green-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-l-4 border-l-orange-500 bg-white">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600 font-medium">Open Requests</p>
                        <p className="text-3xl font-bold text-gray-900">{dashboardData?.openRequests ?? '—'}</p>
                      </div>
                      <div className="bg-orange-100 p-3 rounded-lg">
                        <FileText className="h-6 w-6 text-orange-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-l-4 border-l-red-500 bg-white">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600 font-medium">Upcoming Appointments</p>
                        <p className="text-3xl font-bold text-gray-900">{dashboardData?.upcomingAppointments ?? '—'}</p>
                      </div>
                      <div className="bg-red-100 p-3 rounded-lg">
                        <AlertTriangle className="h-6 w-6 text-red-600" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-l-4 border-l-amber-500 bg-white">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-gray-900">
                    <AlertCircle className="h-5 w-5 text-amber-500" />
                    Emergency notifications
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-600">
                    No emergency notification service is configured. Blood requests do not send alerts to donors or hospitals.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-white">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-gray-900">
                    <TrendingUp className="h-5 w-5 text-red-500" />
                    Recent blood requests
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!requests.length && <p className="text-sm text-gray-600">No requests have been submitted.</p>}
                  {requests.filter((request) => matchesSearch(request.patientName, request.bloodGroup, request.hospital)).slice(0, 5).map((request) => (
                    <div key={request.id} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0">
                      <div>
                        <p className="text-sm font-medium">{request.bloodGroup} · {request.unitsNeeded} units</p>
                        <p className="text-xs text-gray-500">{request.hospital}, {request.requestDate}</p>
                      </div>
                      <Badge className={getStatusColor(request.status)}>{request.status}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Emergency News View */}
          {activeScreen === 'emergencyNews' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800">Emergency Blood Alerts</h2>
              </div>
              <Card>
                <CardContent className="pt-6 text-sm text-gray-600">
                  Emergency alerts are not connected to a notification service. No alerts are sent or received by this demo.
                </CardContent>
              </Card>

              {/* Filters */}
              <Card className="bg-white">
                <CardContent className="pt-6">
                  <div className="flex flex-wrap gap-4 items-center">
                    <div className="flex items-center gap-2">
                      <Filter className="h-4 w-4 text-gray-600" />
                      <span className="text-sm font-medium text-gray-700">Filter by Location:</span>
                    </div>
                    <select
                      value={locationFilter}
                      disabled
                      className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    >
                      <option value="all">Filtering unavailable</option>
                    </select>
                  </div>
                </CardContent>
              </Card>

              {/* Emergency Alerts Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {!adminDataBusy && <p className="text-sm text-gray-600">No emergency alert integration is configured.</p>}
                {filteredAlerts.map((alert, index) => (
                  <Card key={alert.id} className="hover:shadow-lg transition-shadow overflow-hidden">
                    {/* Alert Image */}
                    <div className="relative h-40 overflow-hidden">
                      <img 
                        src={emergencyImages[index % emergencyImages.length]} 
                        alt={alert.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                      <div className="absolute top-3 left-3 right-3 flex justify-between items-start">
                        <Badge className={getPriorityColor(alert.priority) + ' backdrop-blur-sm'}>
                          {alert.priority.toUpperCase()}
                        </Badge>
                        <Badge className={getStatusColor(alert.status) + ' backdrop-blur-sm'}>
                          {alert.status}
                        </Badge>
                      </div>
                    </div>

                    <CardHeader>
                      <CardTitle className="text-lg">{alert.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-gray-600 mb-4">{alert.description}</p>
                      
                      <div className="space-y-2 mb-4">
                        <div className="flex items-center gap-2 text-sm text-gray-700">
                          <MapPin className="h-4 w-4 text-red-500" />
                          <span>{alert.location}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-700">
                          <Clock className="h-4 w-4 text-red-500" />
                          <span>{alert.dateTime}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <div className="font-semibold text-red-600">Blood Group: {alert.bloodGroup}</div>
                          <div className="text-gray-600">• {alert.unitsNeeded} units</div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" size="sm">
                          View Details
                        </Button>
                        <Button variant="ghost" size="sm" className="text-blue-600 hover:text-blue-700">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Donor Management View */}
          {activeScreen === 'donors' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-900">Donor and User Management</h2>

              <Card className="bg-white shadow-sm">
                <CardContent className="pt-6">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr className="border-b border-gray-200">
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Name</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Blood Group</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Contact</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Location</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Last Donation</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Total Donations</th>
                          <th className="text-left p-3 text-sm font-semibold text-gray-900">Account / Availability</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white">
                        {donors.filter((donor) => matchesSearch(donor.name, donor.email, donor.phone, donor.bloodGroup, donor.location)).map((donor) => (
                          <tr key={donor.id} className="border-b border-gray-200 hover:bg-gray-50 transition-colors">
                            <td className="p-3 text-sm font-medium text-gray-900">{donor.name}</td>
                            <td className="p-3 text-sm">
                              <Badge className="bg-red-50 text-red-700 border border-red-200">{donor.bloodGroup}</Badge>
                            </td>
                            <td className="p-3 text-sm text-gray-800">
                              <div className="font-medium text-gray-900">{donor.phone}</div>
                              <div className="text-xs text-gray-600">{donor.email}</div>
                            </td>
                            <td className="p-3 text-sm text-gray-800">{donor.location}</td>
                            <td className="p-3 text-sm text-gray-800">{donor.lastDonation}</td>
                            <td className="p-3 text-sm font-semibold text-gray-900">{donor.totalDonations}</td>
                            <td className="p-3 text-sm">
                              <Badge className={getStatusColor(donor.status)}>{donor.status} account</Badge>
                              <p className="mt-1 text-xs text-gray-600">{donor.isAvailable ? 'Marked available' : 'Not available'}</p>
                            </td>
                          </tr>
                        ))}
                        {!adminDataBusy && donors.length === 0 && (
                          <tr><td colSpan={7} className="p-4 text-center text-sm text-gray-600">No donor profiles found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-white shadow-sm">
                <CardHeader><CardTitle>Registered accounts</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="p-3 text-left text-sm">Name</th>
                          <th className="p-3 text-left text-sm">Email</th>
                          <th className="p-3 text-left text-sm">Role</th>
                          <th className="p-3 text-left text-sm">Created</th>
                          <th className="p-3 text-left text-sm">Status</th>
                          <th className="p-3 text-left text-sm">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.filter((account) => matchesSearch(account.name, account.email, account.role, account.phone)).map((account) => (
                          <tr key={account.id} className="border-t">
                            <td className="p-3 text-sm">{account.name}</td>
                            <td className="p-3 text-sm">{account.email}</td>
                            <td className="p-3 text-sm">{account.role}</td>
                            <td className="p-3 text-sm">{new Date(account.createdAt).toLocaleDateString()}</td>
                            <td className="p-3 text-sm">{account.isActive ? 'Active' : 'Disabled'}</td>
                            <td className="p-3">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const action = account.isActive ? 'Disable' : 'Enable';
                                  if (window.confirm(`${action} account ${account.email}?`)) {
                                    void updateUserStatus(account.id, !account.isActive);
                                  }
                                }}
                              >
                                {account.isActive ? 'Disable' : 'Enable'}
                              </Button>
                            </td>
                          </tr>
                        ))}
                        {!adminDataBusy && users.length === 0 && (
                          <tr><td colSpan={6} className="p-4 text-center text-sm text-gray-600">No user accounts found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Blood Inventory View */}
          {activeScreen === 'inventory' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-900">Blood Inventory</h2>
              <Card>
                <CardContent className="pt-6 text-sm text-gray-600">
                  Inventory tracking is not implemented. Blood stock is not recorded or displayed by BloodConnect.
                </CardContent>
              </Card>
            </div>
          )}

          {/* Requests Management View */}
          {activeScreen === 'requests' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-900">Requests Management</h2>

              <div className="grid grid-cols-1 gap-4">
                {!adminDataBusy && requests.length === 0 && (
                  <p className="rounded-lg border bg-white p-6 text-sm text-gray-600">No blood requests have been submitted.</p>
                )}
                {requests.filter((request) => matchesSearch(request.patientName, request.bloodGroup, request.hospital)).map((request) => (
                  <Card key={request.id} className="bg-white shadow-sm">
                    <CardContent className="pt-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex-1 min-w-[200px]">
                          <h3 className="font-semibold text-lg text-gray-900">{request.patientName}</h3>
                          <div className="flex items-center gap-2 mt-2">
                            <Badge className="bg-red-50 text-red-700 border border-red-200 text-lg">{request.bloodGroup}</Badge>
                            <Badge className={getPriorityColor(request.urgency)}>{request.urgency}</Badge>
                            <Badge className={getStatusColor(request.status)}>{request.status}</Badge>
                          </div>
                        </div>
                        
                        <div className="flex-1 min-w-[200px]">
                          <div className="space-y-2 text-sm text-gray-700">
                            <div className="flex items-center gap-2">
                              <Building2 className="h-4 w-4 text-gray-600" />
                              <span className="font-medium text-gray-800">{request.hospital}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Phone className="h-4 w-4 text-gray-600" />
                              <span className="font-medium text-gray-800">{request.contactPhone}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-gray-600" />
                              <span className="font-medium text-gray-800">{request.requestDate}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-center">
                          <div className="text-3xl font-bold text-red-600">{request.unitsNeeded}</div>
                          <div className="text-sm text-gray-600 font-medium">units needed</div>
                        </div>

                        <div className="flex gap-2">
                          {request.status === 'pending' && (
                            <>
                            <Button className="bg-green-500 hover:bg-green-600 text-white" onClick={() => {
                              if (window.confirm(`Approve request ${request.id}?`)) void updateRequestStatus(request.id, 'APPROVED');
                            }}>
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Approve
                            </Button>
                            <Button variant="outline" onClick={() => {
                              if (window.confirm(`Reject request ${request.id}?`)) void updateRequestStatus(request.id, 'REJECTED');
                            }}>Reject</Button>
                            </>
                          )}
                          {request.status === 'approved' && (
                            <Button className="bg-green-500 hover:bg-green-600 text-white" onClick={() => {
                              if (window.confirm(`Mark request ${request.id} fulfilled?`)) void updateRequestStatus(request.id, 'FULFILLED');
                            }}>Mark fulfilled</Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {activeScreen === 'appointments' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-900">Appointment requests</h2>
              {!adminDataBusy && appointmentRequests.length === 0 && (
                <p className="rounded-lg border bg-white p-6 text-sm text-gray-600">No appointment requests have been submitted.</p>
              )}
              {appointmentRequests.filter((appointment) => matchesSearch(
                appointment.donorName, appointment.donorEmail, appointment.hospitalName, appointment.city
              )).map((appointment) => (
                <Card key={appointment.id} className="bg-white">
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
                    <div className="space-y-1">
                      <p className="font-semibold">{appointment.donorName} · {appointment.hospitalName}</p>
                      <p className="text-sm text-gray-600">{appointment.city} · {new Date(appointment.scheduledAt).toLocaleString()}</p>
                      <p className="text-sm text-gray-600">{appointment.donorEmail} · {appointment.donorPhone || 'No phone provided'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={getStatusColor(appointment.status)}>{appointment.status}</Badge>
                      {appointment.status === 'PENDING' && (
                        <>
                          <Button size="sm" onClick={() => {
                            if (window.confirm(`Confirm the appointment for ${appointment.donorName}?`)) {
                              void updateAppointmentStatus(appointment.id, 'CONFIRMED');
                            }
                          }}>
                            Confirm
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => {
                            if (window.confirm(`Cancel the appointment for ${appointment.donorName}?`)) {
                              void updateAppointmentStatus(appointment.id, 'CANCELLED');
                            }
                          }}>
                            Cancel
                          </Button>
                        </>
                      )}
                      {appointment.status === 'CONFIRMED' && (
                        <Button size="sm" onClick={() => {
                          if (window.confirm(`Mark the appointment for ${appointment.donorName} completed?`)) {
                            void updateAppointmentStatus(appointment.id, 'COMPLETED');
                          }
                        }}>
                          Mark completed
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Hospitals View */}
          {activeScreen === 'hospitals' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-900">Hospitals / Blood Banks</h2>
                <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={() => setHospitalFormOpen((open) => !open)}>
                  <Plus className="h-4 w-4 mr-2" />
                  {hospitalFormOpen ? 'Close form' : 'Add hospital'}
                </Button>
              </div>

              {hospitalFormOpen && (
                <Card>
                  <CardHeader><CardTitle>Add hospital for review</CardTitle></CardHeader>
                  <CardContent>
                    <form className="grid grid-cols-1 gap-3 md:grid-cols-2" onSubmit={createHospital}>
                      {([
                        ['name', 'Hospital name'],
                        ['address', 'Address'],
                        ['city', 'City'],
                        ['state', 'State'],
                        ['phone', 'Phone (optional)'],
                        ['email', 'Email (optional)']
                      ] as const).map(([field, label]) => (
                        <label key={field} className="space-y-1 text-sm">
                          <span>{label}</span>
                          <Input
                            required={!['phone', 'email'].includes(field)}
                            type={field === 'email' ? 'email' : 'text'}
                            value={hospitalForm[field]}
                            onChange={(event) => setHospitalForm({ ...hospitalForm, [field]: event.target.value })}
                          />
                        </label>
                      ))}
                      <p className="md:col-span-2 text-sm text-amber-700">New records are unverified and will not appear in donor appointment selection until verified.</p>
                      <Button type="submit" className="md:col-span-2" disabled={hospitalSaving}>
                        {hospitalSaving ? 'Saving…' : 'Add unverified hospital'}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {hospitals.filter((hospital) => matchesSearch(
                  hospital.name, hospital.address, hospital.city, hospital.state
                )).map((hospital) => (
                  <Card key={hospital.id} className="bg-white shadow-sm">
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-lg text-gray-900">{hospital.name}</CardTitle>
                        <div className="flex gap-2">
                          <Badge className={getStatusColor(hospital.status)}>{hospital.status}</Badge>
                          {hospital.verified && (
                            <Badge className="bg-blue-50 text-blue-700 border border-blue-200">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Verified
                            </Badge>
                          )}
                          {!hospital.verified && (
                            <Badge className="bg-amber-50 text-amber-700 border border-amber-200">
                              Unverified
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div className="flex items-start gap-2 text-sm text-gray-800">
                          <MapPin className="h-4 w-4 text-gray-600 mt-0.5" />
                          <span className="font-medium">{hospital.address}, {hospital.city}, {hospital.state}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-800">
                          <Phone className="h-4 w-4 text-gray-600" />
                          <span className="font-medium">{hospital.phone || 'Not provided'}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-800">
                          <Mail className="h-4 w-4 text-gray-600" />
                          <span className="font-medium">{hospital.email || 'Not provided'}</span>
                        </div>

                        <div className="flex gap-2 pt-2">
                          <Button variant="outline" className="flex-1" size="sm" onClick={() => {
                            const isVerified = !hospital.verified;
                            const action = isVerified ? 'verify' : 'remove verification from';
                            if (window.confirm(`Confirm that you want to ${action} ${hospital.name}? Only mark a facility verified after independent checks.`)) {
                              void updateHospitalStatus(hospital.id, { isVerified });
                            }
                          }}>
                            {hospital.verified ? 'Remove verification' : 'Verify facility'}
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => {
                            if (window.confirm(`${hospital.status === 'active' ? 'Deactivate' : 'Reactivate'} ${hospital.name}?`)) {
                              void updateHospitalStatus(hospital.id, { isActive: hospital.status !== 'active' });
                            }
                          }}>
                            {hospital.status === 'active' ? 'Deactivate' : 'Reactivate'}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {!adminDataBusy && hospitals.length === 0 && (
                  <p className="md:col-span-2 rounded-lg border bg-white p-6 text-sm text-gray-600">No hospital records are available.</p>
                )}
              </div>
            </div>
          )}

          {/* Reports & Analytics View */}
          {activeScreen === 'reports' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-800">Reports & Analytics</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-green-500" />
                      Donation Trends
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-8">
                      <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-600">Monthly donation trends chart</p>
                      <p className="text-xs text-gray-400 mt-2">Coming soon...</p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="h-5 w-5 text-blue-500" />
                      Blood Group Distribution
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-8">
                      <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-600">Blood inventory pie chart</p>
                      <p className="text-xs text-gray-400 mt-2">Coming soon...</p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-purple-500" />
                      Donor Demographics
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-8">
                      <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-600">Age and location demographics</p>
                      <p className="text-xs text-gray-400 mt-2">Coming soon...</p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertCircle className="h-5 w-5 text-red-500" />
                      Emergency Response Time
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-8">
                      <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-600">Average response time analysis</p>
                      <p className="text-xs text-gray-400 mt-2">Coming soon...</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Settings View */}
          {activeScreen === 'settings' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-800">Settings</h2>
              <Card>
                <CardContent className="pt-6 text-sm text-amber-800">
                  Settings on this page are local demonstration values and do not configure notification delivery or account security.
                </CardContent>
              </Card>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>General Settings</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4 text-sm text-gray-600">
                      <div className="flex justify-between items-center py-2 border-b">
                        <span>System Name</span>
                        <span className="font-medium">BloodConnect Admin</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b">
                        <span>Version</span>
                        <span className="font-medium">v1.0.0</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b">
                        <span>Last Updated</span>
                        <span className="font-medium">Mar 31, 2025</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Notification Settings</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-700">Emergency Alerts</span>
                        <input 
                          type="checkbox" 
                          checked={notificationSettings.emergencyAlerts}
                          onChange={(e) => setNotificationSettings({...notificationSettings, emergencyAlerts: e.target.checked})}
                          className="rounded" 
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-700">New Donor Registration</span>
                        <input 
                          type="checkbox" 
                          checked={notificationSettings.donorRegistration}
                          onChange={(e) => setNotificationSettings({...notificationSettings, donorRegistration: e.target.checked})}
                          className="rounded" 
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-700">Low Inventory Warnings</span>
                        <input 
                          type="checkbox" 
                          checked={notificationSettings.lowInventory}
                          onChange={(e) => setNotificationSettings({...notificationSettings, lowInventory: e.target.checked})}
                          className="rounded" 
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-700">New Requests</span>
                        <input 
                          type="checkbox" 
                          checked={notificationSettings.newRequests}
                          onChange={(e) => setNotificationSettings({...notificationSettings, newRequests: e.target.checked})}
                          className="rounded" 
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-700">System Updates</span>
                        <input 
                          type="checkbox" 
                          checked={notificationSettings.systemUpdates}
                          onChange={(e) => setNotificationSettings({...notificationSettings, systemUpdates: e.target.checked})}
                          className="rounded" 
                        />
                      </label>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>System Configuration</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <p className="text-sm text-gray-600">Configure system-wide settings and preferences.</p>
                      <Button variant="outline" className="w-full">
                        <Settings className="h-4 w-4 mr-2" />
                        Advanced Configuration
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Data Management</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <Button variant="outline" className="w-full">
                        <Download className="h-4 w-4 mr-2" />
                        Export Data
                      </Button>
                      <Button variant="outline" className="w-full">
                        <Upload className="h-4 w-4 mr-2" />
                        Import Data
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Notifications View */}
          {activeScreen === 'notifications' && (
            <div className="space-y-6">
              <Card>
                <CardContent className="pt-6 text-sm text-amber-800">
                  No notification service is connected. BloodConnect does not send SMS, email, or push alerts.
                </CardContent>
              </Card>
              <h2 className="text-2xl font-bold text-gray-800">Notifications</h2>
              
              {filteredNotifications.length === 0 ? (
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-center py-12">
                      <Bell className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-500 font-medium">No notifications to show</p>
                      <p className="text-sm text-gray-400 mt-2">Alerts are not implemented or delivered by this application.</p>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {filteredNotifications.map((notif) => {
                    const getNotificationIcon = () => {
                      switch (notif.type) {
                        case 'emergency': return <AlertTriangle className="h-5 w-5 text-red-500" />;
                        case 'inventory': return <Package className="h-5 w-5 text-orange-500" />;
                        case 'request': return <FileText className="h-5 w-5 text-blue-500" />;
                        case 'donor': return <Users className="h-5 w-5 text-green-500" />;
                        case 'system': return <Settings className="h-5 w-5 text-gray-500" />;
                        default: return <Bell className="h-5 w-5 text-gray-500" />;
                      }
                    };

                    const getNotificationBg = () => {
                      if (!notif.read) return 'bg-blue-50 border-blue-200';
                      return 'bg-white';
                    };

                    return (
                      <Card key={notif.id} className={`${getNotificationBg()} hover:shadow-md transition-shadow`}>
                        <CardContent className="pt-6">
                          <div className="flex items-start gap-4">
                            <div className={`p-3 rounded-full ${
                              notif.type === 'emergency' ? 'bg-red-100' :
                              notif.type === 'inventory' ? 'bg-orange-100' :
                              notif.type === 'request' ? 'bg-blue-100' :
                              notif.type === 'donor' ? 'bg-green-100' : 'bg-gray-100'
                            }`}>
                              {getNotificationIcon()}
                            </div>
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2 mb-1">
                                <h3 className="font-semibold text-gray-900 text-base">{notif.title}</h3>
                                {!notif.read && (
                                  <Badge className="bg-blue-500 text-white border-0 flex-shrink-0">New</Badge>
                                )}
                              </div>
                              
                              <p className="text-sm text-gray-600 mb-3">{notif.message}</p>
                              
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs text-gray-500">{notif.timestamp}</span>
                                
                                {notif.actionText && notif.actionScreen && (
                                  <Button 
                                    onClick={() => setActiveScreen(notif.actionScreen!)}
                                    size="sm"
                                    className="bg-red-500 hover:bg-red-600 text-white"
                                  >
                                    {notif.actionText}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Profile View */}
          {activeScreen === 'profile' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-gray-800">Admin Profile</h2>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Profile Card */}
                <Card className="lg:col-span-1">
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className="w-32 h-32 bg-gradient-to-br from-red-500 to-red-600 rounded-full mx-auto mb-4 flex items-center justify-center">
                        <User className="h-16 w-16 text-white" />
                      </div>
                      <h3 className="text-xl font-bold text-gray-800 mb-1">{adminProfile.name}</h3>
                      <p className="text-sm text-gray-600 mb-2">{adminProfile.designation}</p>
                      <Badge className="bg-gray-100 text-gray-700 border-0">Administrator account</Badge>
                    </div>

                    <div className="mt-6 pt-6 border-t border-gray-200 space-y-4">
                      <div className="flex items-center gap-3 text-sm">
                        <Building2 className="h-5 w-5 text-gray-400" />
                        <div>
                          <p className="font-medium text-gray-900">{adminProfile.organization}</p>
                          <p className="text-xs text-gray-500 capitalize">{adminProfile.organizationType.replace('-', ' ')}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3 text-sm">
                        <Mail className="h-5 w-5 text-gray-400" />
                        <p className="text-gray-700">{adminProfile.email}</p>
                      </div>
                      
                      <div className="flex items-center gap-3 text-sm">
                        <Phone className="h-5 w-5 text-gray-400" />
                        <p className="text-gray-700">{adminProfile.phone}</p>
                      </div>
                      
                      <div className="flex items-center gap-3 text-sm">
                        <MapPin className="h-5 w-5 text-gray-400" />
                        <p className="text-gray-700">{adminProfile.location}</p>
                      </div>
                      
                      <div className="flex items-center gap-3 text-sm">
                        <Calendar className="h-5 w-5 text-gray-400" />
                        <div>
                          <p className="text-xs text-gray-500">Joined</p>
                          <p className="text-gray-700">{adminProfile.joinedDate}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6">
                      <Button className="w-full" disabled>
                        <Edit className="h-4 w-4 mr-2" />
                        Profile editing unavailable
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Statistics Cards */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Performance Stats */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-red-500" />
                        Performance Statistics
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="mb-4 text-sm text-gray-600">Inventory and emergency-response performance are not tracked by this application.</p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="text-center p-4 bg-blue-50 rounded-lg border border-blue-200">
                          <Package className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                          <p className="text-2xl font-bold text-blue-700">—</p>
                          <p className="text-sm text-blue-600">Units managed</p>
                        </div>
                        
                        <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
                          <CheckCircle className="h-8 w-8 text-green-600 mx-auto mb-2" />
                          <p className="text-2xl font-bold text-green-700">—</p>
                          <p className="text-sm text-green-600">Successful requests</p>
                        </div>
                        
                        <div className="text-center p-4 bg-red-50 rounded-lg border border-red-200">
                          <AlertCircle className="h-8 w-8 text-red-600 mx-auto mb-2" />
                          <p className="text-2xl font-bold text-red-700">—</p>
                          <p className="text-sm text-red-600">Emergencies handled</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Account Settings */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Settings className="h-5 w-5 text-red-500" />
                        Account Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center justify-between py-3 border-b border-gray-200">
                        <div>
                          <p className="font-medium text-gray-800">Two-Factor Authentication</p>
                          <p className="text-sm text-gray-500">Add extra security to your account</p>
                        </div>
                        <Button size="sm" variant="outline" disabled>Unavailable</Button>
                      </div>
                      
                      <div className="flex items-center justify-between py-3 border-b border-gray-200">
                        <div>
                          <p className="font-medium text-gray-800">Email Notifications</p>
                          <p className="text-sm text-gray-500">Receive updates via email</p>
                        </div>
                        <Button size="sm" variant="outline" disabled>Unavailable</Button>
                      </div>
                      
                      <div className="flex items-center justify-between py-3">
                        <div>
                          <p className="font-medium text-gray-800">Change Password</p>
                          <p className="text-sm text-gray-500">Update your account password</p>
                        </div>
                        <Button size="sm" variant="outline" disabled>Unavailable</Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Activity Log */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Activity className="h-5 w-5 text-red-500" />
                        Recent Activity
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="mb-3 text-sm text-amber-800">Sample activity only; no admin audit log is implemented.</p>
                      <div className="space-y-3">
                        {[
                          { action: 'Updated blood inventory', time: '10 minutes ago', icon: Package },
                          { action: 'Approved blood request #4521', time: '1 hour ago', icon: CheckCircle },
                          { action: 'Created emergency alert', time: '3 hours ago', icon: AlertCircle },
                          { action: 'Verified new donor registration', time: '5 hours ago', icon: Users }
                        ].map((activity, idx) => (
                          <div key={idx} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                            <activity.icon className="h-4 w-4 text-gray-400" />
                            <div className="flex-1">
                              <p className="text-sm text-gray-800">{activity.action}</p>
                              <p className="text-xs text-gray-500">{activity.time}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* Admin Communication View */}
          {activeScreen === 'communication' && (
            <div className="space-y-6">
              <Card>
                <CardContent className="pt-6 text-sm text-amber-800">
                  Demonstration-only sample posts. They are not shared with other users and do not represent verified facilities or inventory.
                </CardContent>
              </Card>
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-800">Admin Communication Hub</h2>
                <Button disabled className="bg-gray-300 text-gray-600">
                  <Plus className="h-4 w-4 mr-2" />
                  Posting unavailable
                </Button>
              </div>

              {/* Filter Tabs */}
              <Card>
                <CardContent className="pt-6">
                  <div className="flex flex-wrap gap-2">
                    <Button disabled variant="outline" className="border-red-500 text-red-600">All Posts</Button>
                    <Button disabled variant="outline">Urgent Needs</Button>
                    <Button disabled variant="outline">Surplus</Button>
                    <Button disabled variant="outline">Inventory Updates</Button>
                    <Button disabled variant="outline">General</Button>
                  </div>
                </CardContent>
              </Card>

              {/* Communication Posts */}
              <div className="space-y-4">
                {communicationPosts.map((post) => (
                  <Card key={post.id} className={`${
                    post.priority === 'critical' ? 'border-l-4 border-l-red-500' :
                    post.priority === 'high' ? 'border-l-4 border-l-orange-500' :
                    'border-l-4 border-l-gray-300'
                  }`}>
                    <CardContent className="pt-6">
                      <div className="space-y-4">
                        {/* Post Header */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3 flex-1">
                            <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-red-600 rounded-full flex items-center justify-center flex-shrink-0">
                              <User className="h-6 w-6 text-white" />
                            </div>
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <h3 className="font-semibold text-gray-900">{post.author}</h3>
                                <Badge className="bg-blue-100 text-blue-700 border-blue-300">
                                  {post.organizationType === 'blood-bank' ? 'Blood Bank' : 'Hospital'}
                                </Badge>
                                {post.priority === 'critical' && (
                                  <Badge className="bg-red-500 text-white border-0">
                                    <AlertTriangle className="h-3 w-3 mr-1" />
                                    Critical
                                  </Badge>
                                )}
                                {post.priority === 'high' && (
                                  <Badge className="bg-orange-500 text-white border-0">High Priority</Badge>
                                )}
                              </div>
                              <p className="text-sm text-gray-600">{post.organization}</p>
                              <p className="text-xs text-gray-500 mt-1">{post.timestamp}</p>
                            </div>
                          </div>
                          
                          <Badge className={`${
                            post.category === 'urgent-need' ? 'bg-red-100 text-red-700 border-red-300' :
                            post.category === 'surplus' ? 'bg-green-100 text-green-700 border-green-300' :
                            post.category === 'inventory-update' ? 'bg-blue-100 text-blue-700 border-blue-300' :
                            'bg-gray-100 text-gray-700 border-gray-300'
                          }`}>
                            {post.category.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                          </Badge>
                        </div>

                        {/* Post Title */}
                        <h4 className="text-lg font-semibold text-gray-900">{post.title}</h4>

                        {/* Blood Group Info */}
                        {post.bloodGroup && (
                          <div className="flex flex-wrap gap-3">
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg">
                              <Package className="h-4 w-4 text-red-600" />
                              <span className="text-sm font-medium text-red-700">Blood Group: {post.bloodGroup}</span>
                            </div>
                            {post.unitsNeeded && (
                              <div className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 border border-orange-200 rounded-lg">
                                <AlertCircle className="h-4 w-4 text-orange-600" />
                                <span className="text-sm font-medium text-orange-700">Need: {post.unitsNeeded} units</span>
                              </div>
                            )}
                            {post.unitsAvailable && (
                              <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded-lg">
                                <CheckCircle className="h-4 w-4 text-green-600" />
                                <span className="text-sm font-medium text-green-700">Available: {post.unitsAvailable} units</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Post Content */}
                        <p className="text-gray-700 leading-relaxed">{post.content}</p>

                        {/* Post Actions */}
                        <div className="flex items-center gap-6 pt-4 border-t border-gray-200">
                          <button 
                            className={`flex items-center gap-2 text-sm transition-colors ${
                              post.liked ? 'text-red-500' : 'text-gray-500 hover:text-red-500'
                            }`}
                            onClick={() => {
                              setCommunicationPosts(prev => prev.map(p => 
                                p.id === post.id 
                                  ? { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 }
                                  : p
                              ));
                            }}
                          >
                            <Heart className={`h-5 w-5 ${post.liked ? 'fill-current' : ''}`} />
                            <span className="font-medium">{post.likes}</span>
                          </button>
                          
                          <button disabled className="flex items-center gap-2 text-sm text-gray-500">
                            <MessageSquare className="h-5 w-5" />
                            <span className="font-medium">{post.replies}</span>
                          </button>

                          <Button size="sm" disabled className="ml-auto">
                            <Phone className="h-4 w-4 mr-2" />
                            Contact unavailable
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Quick Stats */}
              <Card className="bg-gradient-to-r from-red-50 to-orange-50 border-red-200">
                <CardContent className="pt-6">
                  <h3 className="font-semibold text-gray-800 mb-4">Communication Stats (This Month)</h3>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="text-center">
                      <p className="text-3xl font-bold text-red-600">42</p>
                      <p className="text-sm text-gray-600">Total Posts</p>
                    </div>
                    <div className="text-center">
                      <p className="text-3xl font-bold text-orange-600">18</p>
                      <p className="text-sm text-gray-600">Urgent Requests</p>
                    </div>
                    <div className="text-center">
                      <p className="text-3xl font-bold text-green-600">35</p>
                      <p className="text-sm text-gray-600">Successful Connections</p>
                    </div>
                    <div className="text-center">
                      <p className="text-3xl font-bold text-blue-600">156</p>
                      <p className="text-sm text-gray-600">Units Coordinated</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}