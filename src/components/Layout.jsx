import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
    LayoutDashboard,
    Utensils,
    Package,
    Clock,
    Users,
    BarChart3,
    LogOut,
    ChefHat,
    Receipt,
    Store,
    Building2,
    ShoppingCart,
    FileText
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import styles from './Layout.module.css';

const Layout = () => {
    const { profile, signOut, isAdmin, isCajero, isMesero, isCocina } = useAuth();
    const navigate = useNavigate();

    const handleSignOut = async () => {
        await signOut();
        navigate('/login');
    };

    const menuItems = [
        { icon: LayoutDashboard, label: 'Principal', path: '/', roles: ['ADMIN'] },
        { icon: Store, label: 'Ventas', path: '/pos', roles: ['ADMIN', 'CAJERO', 'MESERO'] },
        { icon: Building2, label: 'Sucursales', path: '/branches', roles: ['ADMIN'] },
        { icon: ChefHat, label: 'Comandas', path: '/kitchen', roles: ['ADMIN', 'COCINA'] },
        { icon: Package, label: 'Inventario', path: '/inventory', roles: ['ADMIN'] },
        { icon: Clock, label: 'Caja', path: '/shifts', roles: ['ADMIN', 'CAJERO'] },
        { icon: Receipt, label: 'Gastos', path: '/expenses', roles: ['ADMIN', 'CAJERO'] },
        { icon: Users, label: 'Usuarios', path: '/users', roles: ['ADMIN'] },
        { icon: ShoppingCart, label: 'Consumo', path: '/staff', roles: ['ADMIN'] },
        { icon: FileText, label: 'Historial Ventas', path: '/sales', roles: ['ADMIN', 'CAJERO', 'MESERO'] },
        { icon: BarChart3, label: 'Reportes', path: '/reports', roles: ['ADMIN'] },
    ];

    const filteredMenu = menuItems.filter(item =>
        !item.roles || item.roles.includes(profile?.role)
    );

    return (
        <div className={styles.layout}>
            <aside className={styles.sidebar}>
                <div className={styles.sidebarHeader}>
                    <img src="/olaf-logo.png" className={styles.logoImg} alt="Olaf Logo" />
                    <span className={styles.logo}>OLAF POS</span>
                </div>
                <nav className={styles.nav}>
                    {filteredMenu.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) =>
                                `${styles.navItem} ${isActive ? styles.activeNavItem : ''}`
                            }
                        >
                            <item.icon size={20} />
                            <span>{item.label}</span>
                        </NavLink>
                    ))}
                </nav>

                <div className={styles.sidebarFooter}>
                    <div className={styles.profileMini}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div className={styles.userName} style={{ color: 'white', fontSize: '0.85rem' }}>
                                {profile?.full_name?.split(' ')[0] || 'Usuario'}
                            </div>
                            <div className={styles.userRoleSidebar}>
                                {profile?.role} | {profile?.branches?.name || 'Central'}
                            </div>
                        </div>
                        <button className={styles.logoutBtn} onClick={handleSignOut} title="Cerrar Sesión">
                            <LogOut size={18} />
                        </button>
                    </div>
                </div>
            </aside>

            <main className={styles.main}>
                <section className={styles.content}>
                    <Outlet />
                </section>
            </main>
        </div>
    );
};

export default Layout;
