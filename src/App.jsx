import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import POS from './pages/POS';
import Kitchen from './pages/Kitchen';
import Inventory from './pages/Inventory';
import Shifts from './pages/Shifts';
import Expenses from './pages/Expenses';
import StaffConsumption from './pages/StaffConsumption';
import Reports from './pages/Reports';
import Branches from './pages/Branches';
import Users from './pages/Users';
import Sales from './pages/Sales';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route path="/" element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route index element={<Dashboard />} />
            <Route path="pos" element={<POS />} />
            <Route path="kitchen" element={<Kitchen />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="branches" element={<Branches />} />
            <Route path="shifts" element={<Shifts />} />
            <Route path="expenses" element={<Expenses />} />
            <Route path="staff" element={<StaffConsumption />} />
            <Route path="users" element={<Users />} />
            <Route path="sales" element={<Sales />} />
            <Route path="reports" element={<Reports />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
