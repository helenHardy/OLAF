import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    DollarSign,
    ShoppingCart,
    Users,
    AlertCircle,
    TrendingUp,
    Package,
    Clock
} from 'lucide-react';

const Dashboard = () => {
    const [stats, setStats] = useState({
        salesToday: 0,
        openOrders: 0,
        lowStock: 0,
        debts: 0
    });
    const [loading, setLoading] = useState(true);
    const { profile } = useAuth();

    useEffect(() => {
        fetchStats();
    }, [profile?.branch_id]);

    const fetchStats = async () => {
        if (!profile?.branch_id) {
            console.log('Waiting for profile/branch...');
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const today = new Date().toISOString().split('T')[0];

            const [salesRes, ordersRes, stockRes, debtRes] = await Promise.all([
                supabase.from('sales').select('total_amount').eq('branch_id', profile.branch_id).eq('status', 'PAID').gte('created_at', today),
                supabase.from('sales').select('id', { count: 'exact' }).eq('branch_id', profile.branch_id).eq('status', 'OPEN'),
                supabase.from('inventory').select('id', { count: 'exact' }).eq('branch_id', profile.branch_id).lt('quantity', 10),
                supabase.from('staff_consumption').select('quantity, products(base_price)').eq('branch_id', profile.branch_id).eq('type', 'DEBT')
            ]);

            const totalSales = salesRes.data?.reduce((sum, s) => sum + parseFloat(s.total_amount), 0) || 0;
            const totalDebt = debtRes.data?.reduce((sum, d) => sum + (parseFloat(d.quantity) * parseFloat(d.products?.base_price || 0)), 0) || 0;

            setStats({
                salesToday: totalSales,
                openOrders: ordersRes.count || 0,
                lowStock: stockRes.count || 0,
                debts: totalDebt
            });
        } catch (error) {
            console.error('Error fetching dashboard stats:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const cards = [
        { label: 'Ventas de Hoy', value: `Bs${stats.salesToday.toFixed(2)}`, icon: DollarSign, color: 'var(--success)', desc: 'Ventas pagadas hoy' },
        { label: 'Comandas Abiertas', value: stats.openOrders, icon: ShoppingCart, color: 'var(--info)', desc: 'Pedidos por cobrar' },
        { label: 'Stock Crítico', value: stats.lowStock, icon: AlertCircle, color: 'var(--danger)', desc: 'Productos bajo el mínimo' },
        { label: 'Deuda Personal', value: `Bs${stats.debts.toFixed(2)}`, icon: Users, color: 'var(--warning)', desc: 'Total pendiente de cobro' }
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <header>
                <h1 style={{ fontSize: '2rem', fontWeight: 800 }}>Bienvenido, {profile?.full_name?.split(' ')[0]}</h1>
                <p style={{ color: 'var(--text-light)' }}>Resumen operativo de {profile?.branches?.name || 'Sede Central'}</p>
            </header>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem' }}>
                {cards.map((card, i) => (
                    <div key={i} style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ padding: '0.75rem', background: `${card.color}15`, color: card.color, borderRadius: '12px' }}>
                                <card.icon size={24} />
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase' }}>Live</span>
                        </div>
                        <div>
                            <h3 style={{ fontSize: '0.9rem', color: 'var(--text-light)', fontWeight: 600 }}>{card.label}</h3>
                            <p style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--text)' }}>
                                {loading ? '...' : card.value}
                            </p>
                        </div>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>{card.desc}</p>
                    </div>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
                <div style={{ background: 'var(--surface)', padding: '2rem', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)' }}>
                    <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Acciones Rápidas</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem' }}>
                        {[
                            { label: 'Nueva Venta', icon: ShoppingCart, color: 'var(--primary)', path: '/pos' },
                            { label: 'Ver Cocina', icon: Package, color: 'var(--accent)', path: '/kitchen' },
                            { label: 'Abrir Turno', icon: Clock, color: 'var(--success)', path: '/shifts' },
                        ].map((action, i) => (
                            <a key={i} href={action.path} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem', padding: '1.5rem', borderRadius: 'var(--radius)', background: 'var(--bg)', transition: 'all 0.2s ease' }}>
                                <action.icon size={28} color={action.color} />
                                <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{action.label}</span>
                            </a>
                        ))}
                    </div>
                </div>

                <div style={{ background: 'var(--secondary)', color: 'white', padding: '2rem', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', gap: '1rem' }}>
                    <TrendingUp size={48} color="var(--accent)" style={{ margin: '0 auto' }} />
                    <h3 style={{ fontWeight: 800 }}>Olaf Analytics</h3>
                    <p style={{ fontSize: '0.85rem', opacity: 0.8 }}>Consulta reportes detallados para tomar mejores decisiones.</p>
                    <a href="/reports" style={{ background: 'var(--primary)', padding: '0.75rem', borderRadius: '50px', fontWeight: 700, fontSize: '0.9rem' }}>Ver Reportes</a>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
