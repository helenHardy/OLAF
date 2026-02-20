import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Clock,
    ChefHat,
    CheckCircle2,
    AlertCircle,
    Play
} from 'lucide-react';
import styles from './Kitchen.module.css';

const Kitchen = () => {
    const [orders, setOrders] = useState([]);
    const [historyOrders, setHistoryOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('active'); // 'active' or 'history'
    const { profile } = useAuth();

    useEffect(() => {
        fetchOrders();

        const subscription = supabase
            .channel('kitchen-updates')
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'sale_items'
            }, () => {
                fetchOrders(true);
            })
            .subscribe();

        return () => {
            supabase.removeChannel(subscription);
        };
    }, [profile?.branch_id]);

    const fetchOrders = async (isSilent = false) => {
        if (!profile?.branch_id) {
            setLoading(false);
            return;
        }
        try {
            if (!isSilent) setLoading(true);

            // Start of today
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const { data, error } = await supabase
                .from('sales')
                .select(`
                    id, 
                    table_number, 
                    created_at,
                    sale_items(id, quantity, kitchen_status, products(name))
                `)
                .eq('branch_id', profile?.branch_id)
                .eq('type', 'WAITER')
                .gte('created_at', today.toISOString())
                .order('created_at', { ascending: true });

            if (error) throw error;

            // Separate active and history
            // Active: items in PENDING or PREPARING status
            const active = data.map(order => ({
                ...order,
                sale_items: order.sale_items.filter(item =>
                    ['PENDING', 'PREPARING'].includes(item.kitchen_status)
                )
            })).filter(order => order.sale_items.length > 0);

            // History: items in READY or DELIVERED status
            const history = data.map(order => ({
                ...order,
                sale_items: order.sale_items.filter(item =>
                    ['READY', 'DELIVERED'].includes(item.kitchen_status)
                )
            })).filter(order => order.sale_items.length > 0)
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            setOrders(active);
            setHistoryOrders(history);
        } catch (error) {
            console.error('Error fetching kitchen orders:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const updateStatus = async (itemId, currentStatus) => {
        const statusFlow = {
            'PENDING': 'PREPARING',
            'PREPARING': 'READY',
            'READY': 'DELIVERED'
        };

        const nextStatus = statusFlow[currentStatus];
        if (!nextStatus) return;

        try {
            const { error } = await supabase
                .from('sale_items')
                .update({ kitchen_status: nextStatus })
                .eq('id', itemId);

            if (error) throw error;
            fetchOrders(true);
        } catch (error) {
            alert('Error updating status: ' + error.message);
        }
    };

    const getStatusLabel = (status) => {
        switch (status) {
            case 'PENDING': return 'Esperando';
            case 'PREPARING': return 'Cocinando';
            case 'READY': return 'Listo';
            case 'DELIVERED': return 'Entregado';
            default: return status;
        }
    };

    const getStatusIcon = (status) => {
        switch (status) {
            case 'PENDING': return <Play size={18} />;
            case 'PREPARING': return <ChefHat size={18} />;
            case 'READY': return <CheckCircle2 size={18} />;
            case 'DELIVERED': return <CheckCircle2 size={18} color="var(--success)" />;
            default: return null;
        }
    };

    const currentOrders = view === 'active' ? orders : historyOrders;

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
                    <h1 className={styles.title}>
                        Monitor Comandas
                    </h1>

                    <div className={styles.tabs}>
                        <button
                            className={`${styles.tabBtn} ${view === 'active' ? styles.activeTab : ''}`}
                            onClick={() => setView('active')}
                        >
                            Pendientes <span className={styles.historyBadge}>{orders.length}</span>
                        </button>
                        <button
                            className={`${styles.tabBtn} ${view === 'history' ? styles.activeTab : ''}`}
                            onClick={() => setView('history')}
                        >
                            Historial Hoy <span className={styles.historyBadge}>{historyOrders.length}</span>
                        </button>
                    </div>
                </div>
            </header>

            {loading ? (
                <div style={{ padding: '4rem', textAlign: 'center' }}>Cargando...</div>
            ) : currentOrders.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)', gap: '1rem' }}>
                    <ChefHat size={64} opacity={0.2} />
                    <p>{view === 'active' ? 'No hay comandas pendientes' : 'No hay historial de hoy'}</p>
                </div>
            ) : (
                <div className={styles.board}>
                    {currentOrders.map(order => {
                        const mainStatus = order.sale_items[0]?.kitchen_status || 'PENDING';

                        return (
                            <div key={order.id} className={styles.orderCard} data-status={mainStatus}>
                                <div className={styles.orderHeader}>
                                    <div className={styles.orderMeta}>
                                        <h3 style={{ textTransform: 'uppercase' }}>Mesa {order.table_number || 'Llevar'}</h3>
                                        <span className={styles.orderTime}>
                                            <Clock size={12} />
                                            {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                    <AlertCircle size={20} style={{ opacity: 0.3 }} />
                                </div>

                                <ul className={styles.orderItems}>
                                    {order.sale_items.map(item => (
                                        <li key={item.id} className={styles.item}>
                                            <div style={{ display: 'flex', alignItems: 'center' }}>
                                                <span className={styles.itemQuantity}>x{item.quantity}</span>
                                                <span className={styles.itemName} style={{ fontSize: '1rem' }}>{item.products?.name}</span>
                                            </div>
                                            {view === 'active' && (
                                                <button
                                                    className={`${styles.statusBtn} ${item.kitchen_status === 'PENDING' ? styles.btnPending : item.kitchen_status === 'PREPARING' ? styles.btnPreparing : styles.btnReady}`}
                                                    onClick={() => updateStatus(item.id, item.kitchen_status)}
                                                    style={{ width: 'auto', padding: '0.5rem 1rem', fontSize: '0.8rem', borderRadius: '50px' }}
                                                >
                                                    {getStatusIcon(item.kitchen_status)}
                                                    {getStatusLabel(item.kitchen_status)}
                                                </button>
                                            )}
                                            {view === 'history' && (
                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.2rem' }}>
                                                    <span style={{ fontSize: '0.8rem', color: item.kitchen_status === 'READY' ? 'var(--info)' : 'var(--success)', fontWeight: 800 }}>
                                                        ✓ {getStatusLabel(item.kitchen_status).toUpperCase()}
                                                    </span>
                                                    {item.kitchen_status === 'READY' && (
                                                        <button
                                                            className={styles.statusBtn}
                                                            onClick={() => updateStatus(item.id, 'READY')}
                                                            style={{ width: 'auto', padding: '0.3rem 0.6rem', fontSize: '0.6rem', borderRadius: '50px', background: 'var(--success)' }}
                                                        >
                                                            Marcar Entregado
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>

                                <div className={styles.orderFooter}>
                                    <p style={{ fontSize: '0.7rem', color: 'var(--text-light)', textAlign: 'center', letterSpacing: '1px' }}>
                                        #{order.id.split('-')[0].toUpperCase()}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default Kitchen;
