import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Search,
    Filter,
    FileText,
    Calendar,
    ChevronRight,
    Trash2,
    X,
    Eye
} from 'lucide-react';
import styles from './Sales.module.css';

const Sales = () => {
    const [sales, setSales] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSale, setSelectedSale] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);

    // Date Filters
    const now = new Date();
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
    const [selectedDay, setSelectedDay] = useState(now.getDate()); // 1-31 or 'ALL'

    const { profile, isAdmin } = useAuth();

    useEffect(() => {
        if (profile?.branch_id) {
            fetchSales();
        }
    }, [profile?.branch_id, selectedYear, selectedMonth, selectedDay]);

    const fetchSales = async () => {
        try {
            setLoading(true);

            let query = supabase
                .from('sales')
                .select(`
                    *,
                    profiles(full_name),
                    sale_items(
                        id, 
                        quantity, 
                        unit_price, 
                        products(name)
                    )
                `)
                .eq('branch_id', profile.branch_id);

            // Date filtering logic
            let start, end;
            if (selectedDay !== 'ALL') {
                start = new Date(selectedYear, selectedMonth - 1, selectedDay, 0, 0, 0);
                end = new Date(selectedYear, selectedMonth - 1, selectedDay, 23, 59, 59);
            } else if (selectedMonth !== 'ALL') {
                start = new Date(selectedYear, selectedMonth - 1, 1, 0, 0, 0);
                end = new Date(selectedYear, selectedMonth, 0, 23, 59, 59);
            } else {
                start = new Date(selectedYear, 0, 1, 0, 0, 0);
                end = new Date(selectedYear, 11, 31, 23, 59, 59);
            }

            query = query
                .gte('created_at', start.toISOString())
                .lte('created_at', end.toISOString())
                .order('created_at', { ascending: false });

            const { data, error } = await query;

            if (error) throw error;
            setSales(data || []);
        } catch (error) {
            console.error('Error fetching sales:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleVoidSale = async (saleId) => {
        if (!isAdmin) return;
        if (!confirm('¿Estás seguro de anular esta venta? Esta acción no se puede deshacer.')) return;

        try {
            const { error } = await supabase
                .from('sales')
                .update({ status: 'VOID' })
                .eq('id', saleId);

            if (error) throw error;
            fetchSales();
            setShowDetailModal(false);
        } catch (error) {
            alert('Error al anular venta: ' + error.message);
        }
    };

    const getStatusLabel = (status) => {
        switch (status) {
            case 'PAID': return 'Pagado';
            case 'OPEN': return 'Abierto';
            case 'VOID': return 'Anulado';
            default: return status;
        }
    };

    const filteredSales = sales.filter(s =>
        s.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.table_number?.includes(searchTerm) ||
        s.profiles?.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div className={styles.headerTop}>
                    <div>
                        <h1 className={styles.title}>Historial de Ventas</h1>
                        <p className={styles.subtitle}>Registro de todas las transacciones de esta sucursal</p>
                    </div>
                    <div className={styles.searchWrapper}>
                        <Search size={18} className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder="Buscar..."
                            className={styles.input}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className={styles.filtersBar}>
                    <div className={styles.dateFilters}>
                        <div className={styles.filterGroup}>
                            <label>Año</label>
                            <select
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                                className={styles.select}
                            >
                                {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </div>

                        <div className={styles.filterGroup}>
                            <label>Mes</label>
                            <select
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value === 'ALL' ? 'ALL' : parseInt(e.target.value))}
                                className={styles.select}
                            >
                                <option value="ALL">Todos</option>
                                {[
                                    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
                                    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'
                                ].map((m, i) => (
                                    <option key={i} value={i + 1}>{m}</option>
                                ))}
                            </select>
                        </div>

                        <div className={styles.filterGroup}>
                            <label>Día</label>
                            <select
                                value={selectedDay}
                                onChange={(e) => setSelectedDay(e.target.value === 'ALL' ? 'ALL' : parseInt(e.target.value))}
                                className={styles.select}
                                disabled={selectedMonth === 'ALL'}
                            >
                                <option value="ALL">Todos los días</option>
                                {Array.from({ length: new Date(selectedYear, selectedMonth, 0).getDate() }, (_, i) => i + 1).map(d => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className={styles.stats}>
                        <div className={styles.statItem}>
                            <span>Ventas:</span>
                            <strong>{filteredSales.length}</strong>
                        </div>
                        <div className={styles.statItem}>
                            <span>Efectivo:</span>
                            <strong style={{ color: 'var(--success)' }}>Bs{filteredSales.reduce((sum, s) => sum + (s.status !== 'VOID' ? parseFloat(s.cash_amount || 0) : 0), 0).toFixed(2)}</strong>
                        </div>
                        <div className={styles.statItem}>
                            <span>Transf/QR:</span>
                            <strong style={{ color: 'var(--info)' }}>Bs{filteredSales.reduce((sum, s) => sum + (s.status !== 'VOID' ? parseFloat(s.qr_amount || 0) : 0), 0).toFixed(2)}</strong>
                        </div>
                        <div className={styles.statItem}>
                            <span>Total:</span>
                            <strong className={styles.statTotal}>Bs{filteredSales.reduce((sum, s) => sum + (s.status !== 'VOID' ? parseFloat(s.total_amount) : 0), 0).toFixed(2)}</strong>
                        </div>
                    </div>
                </div>
            </header >

            <div className={styles.card}>
                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>ID Venta</th>
                                <th>Fecha</th>
                                <th>Empleado</th>
                                <th>Mesa / Tipo</th>
                                <th>Pago</th>
                                <th>Total</th>
                                <th>Estado</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="7" className={styles.empty}>Cargando ventas...</td></tr>
                            ) : filteredSales.length === 0 ? (
                                <tr><td colSpan="7" className={styles.empty}>No se encontraron ventas</td></tr>
                            ) : filteredSales.map((sale) => (
                                <tr key={sale.id}>
                                    <td className={styles.idCell}>#{sale.id.split('-')[0]}</td>
                                    <td>
                                        <div className={styles.dateCell}>
                                            <Calendar size={14} />
                                            {new Date(sale.created_at).toLocaleDateString()} {new Date(sale.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </td>
                                    <td>{sale.profiles?.full_name}</td>
                                    <td>
                                        <span className={styles.typeBadge}>
                                            {sale.type === 'DIRECT' ? 'Directa' : `Mesa ${sale.table_number}`}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                            <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>{sale.payment_method || 'EFECTIVO'}</span>
                                            {sale.payment_method === 'MIXTO' && (
                                                <span style={{ fontSize: '0.65rem', opacity: 0.6 }}>
                                                    Bs{parseFloat(sale.cash_amount).toFixed(2)} / Bs{(parseFloat(sale.total_amount) - parseFloat(sale.cash_amount)).toFixed(2)}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className={styles.amount}>Bs{parseFloat(sale.total_amount).toFixed(2)}</td>
                                    <td>
                                        <span className={`${styles.statusBadge} ${styles[sale.status.toLowerCase()]}`}>
                                            {getStatusLabel(sale.status)}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            className={styles.viewBtn}
                                            onClick={() => { setSelectedSale(sale); setShowDetailModal(true); }}
                                        >
                                            <Eye size={16} />
                                            Detalle
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {
                showDetailModal && selectedSale && (
                    <div className={styles.modalOverlay}>
                        <div className={styles.modal}>
                            <div className={styles.modalHeader}>
                                <h2>Detalle de Venta #{selectedSale.id.split('-')[0]}</h2>
                                <button className={styles.closeBtn} onClick={() => setShowDetailModal(false)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <div className={styles.modalBody}>
                                <div className={styles.saleMeta}>
                                    <div className={styles.metaItem}>
                                        <span>Estado:</span>
                                        <strong className={styles[selectedSale.status.toLowerCase()]}>{getStatusLabel(selectedSale.status)}</strong>
                                    </div>
                                    <div className={styles.metaItem}>
                                        <span>Fecha:</span>
                                        <strong>{new Date(selectedSale.created_at).toLocaleString()}</strong>
                                    </div>
                                    <div className={styles.metaItem}>
                                        <span>Atendido por:</span>
                                        <strong>{selectedSale.profiles?.full_name}</strong>
                                    </div>
                                </div>

                                <div className={styles.itemsList}>
                                    <h3>Productos</h3>
                                    {selectedSale.sale_items.map(item => (
                                        <div key={item.id} className={styles.itemRow}>
                                            <div className={styles.itemName}>
                                                <span className={styles.qty}>x{item.quantity}</span>
                                                {item.products?.name}
                                            </div>
                                            <div className={styles.itemPrice}>
                                                Bs{(parseFloat(item.unit_price) * parseFloat(item.quantity)).toFixed(2)}
                                            </div>
                                        </div>
                                    ))}
                                    <div className={styles.totalRow}>
                                        <span>Total</span>
                                        <span>Bs{parseFloat(selectedSale.total_amount).toFixed(2)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className={styles.modalFooter}>
                                {isAdmin && selectedSale.status !== 'VOID' && (
                                    <button className={styles.voidBtn} onClick={() => handleVoidSale(selectedSale.id)}>
                                        <Trash2 size={16} />
                                        Anular Venta
                                    </button>
                                )}
                                <button className={styles.primaryBtn} onClick={() => setShowDetailModal(false)}>Cerrar</button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    );
};

export default Sales;
