import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from "@/components/ui/toaster";
import Layout from '@/components/layout/Layout';

// Placeholder Pages
import Landing from '@/pages/Landing';
import Dashboard from '@/pages/Dashboard';
import Monitor from '@/pages/Monitor';
import Profile from '@/pages/Profile';
import TripHistory from '@/pages/TripHistory';
import CrashLogs from '@/pages/CrashLogs';
import Settings from '@/pages/Settings';
import Login from '@/pages/Login';
import Register from '@/pages/Register';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Protected Routes inside Layout */}
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/monitor" element={<Monitor />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/trips" element={<TripHistory />} />
          <Route path="/crashes" element={<CrashLogs />} />
          <Route path="/settings" element={<Settings />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}
