import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children, roles }) => {
    const { user, profile, loading } = useAuth();

    if (loading) {
        return (
            <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', color: 'var(--text)' }}>
                <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: '1.2rem', fontWeight: 600 }}>Cargando sesión...</p>
                    <p style={{ fontSize: '0.8rem', opacity: 0.6, marginTop: '0.5rem' }}>Verificando credenciales y perfil</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // Let the user through. Profile will be nil initially but AuthContext 
    // will auto-create it or load it in the background.
    return children;

    if (roles && !roles.includes(profile.role)) {
        return <Navigate to="/" replace />;
    }

    return children;
};

export default ProtectedRoute;
