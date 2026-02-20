import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    ArcElement,
    Filler,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { TrendingUp, Package, Users } from 'lucide-react';
import styles from './Reports.module.css';

ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

const Reports = () => {
    const [topProducts, setTopProducts] = useState([]);
    const [staffDebts, setStaffDebts] = useState([]);
    const [revenueMetrics, setRevenueMetrics] = useState({
        total: 0,
        cash: 0,
        qr: 0,
        expenses: 0
    });
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState('day'); // 'day', 'month', 'year'
    const [filterValue, setFilterValue] = useState(new Date().toISOString().split('T')[0]);
    const { profile } = useAuth();

    useEffect(() => {
        fetchReportData();
    }, [profile?.branch_id, filterType, filterValue]);

    const fetchReportData = async () => {
        if (!profile?.branch_id) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);

            let startDate, endDate;
            const now = new Date(filterValue);

            if (filterType === 'day') {
                startDate = new Date(now);
                startDate.setHours(0, 0, 0, 0);
                endDate = new Date(now);
                endDate.setHours(23, 59, 59, 999);
            } else if (filterType === 'month') {
                startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
            } else {
                startDate = new Date(now.getFullYear(), 0, 1);
                endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
            }

            const [prodRes, debtRes, salesRes, expRes, staffPaidRes] = await Promise.all([
                supabase.from('sale_items')
                    .select('quantity, products(name), sales!inner(created_at, status, branch_id)')
                    .eq('sales.status', 'PAID')
                    .eq('sales.branch_id', profile.branch_id)
                    .gte('sales.created_at', startDate.toISOString())
                    .lte('sales.created_at', endDate.toISOString()),
                supabase.from('staff_consumption')
                    .select('quantity, profiles(id, full_name), products(base_price)')
                    .eq('type', 'DEBT'),
                supabase.from('sales')
                    .select('total_amount, cash_amount, qr_amount, created_at')
                    .eq('status', 'PAID')
                    .eq('branch_id', profile.branch_id)
                    .gte('created_at', startDate.toISOString())
                    .lte('created_at', endDate.toISOString()),
                supabase.from('expenses')
                    .select('amount, created_at')
                    .eq('branch_id', profile.branch_id)
                    .gte('created_at', startDate.toISOString())
                    .lte('created_at', endDate.toISOString()),
                supabase.from('staff_consumption')
                    .select('quantity, created_at, type, products(base_price)')
                    .eq('branch_id', profile.branch_id)
                    .eq('type', 'PAID')
                    .gte('created_at', startDate.toISOString())
                    .lte('created_at', endDate.toISOString())
            ]);

            const pMap = {};
            prodRes.data?.forEach(item => {
                const name = item.products?.name;
                pMap[name] = (pMap[name] || 0) + parseFloat(item.quantity);
            });

            // Add Staff Consumption to Product Map
            staffPaidRes.data?.forEach(item => {
                const name = item.products?.name || 'Consumo Personal';
                pMap[name] = (pMap[name] || 0) + parseFloat(item.quantity);
            });

            // Show all products instead of just top 5
            setTopProducts(Object.entries(pMap).sort((a, b) => b[1] - a[1]));

            const dMap = {};
            // Note: debtRes is for UNPAID staff consumption (for the table at the bottom)
            debtRes.data?.forEach(item => {
                const id = item.profiles?.id;
                const name = item.profiles?.full_name;
                const amount = parseFloat(item.quantity) * parseFloat(item.products?.base_price || 0);
                if (!dMap[id]) {
                    dMap[id] = { name, total: 0 };
                }
                dMap[id].total += amount;
            });
            setStaffDebts(Object.entries(dMap).map(([id, data]) => ({ id, ...data })));

            // Calculate Revenue Metrics
            const salesRevenue = salesRes.data?.reduce((sum, s) => sum + parseFloat(s.total_amount), 0) || 0;
            const salesCash = salesRes.data?.reduce((sum, s) => sum + parseFloat(s.cash_amount || 0), 0) || 0;
            const staffCash = staffPaidRes.data?.reduce((sum, c) => sum + (parseFloat(c.products?.base_price || 0) * parseFloat(c.quantity)), 0) || 0;

            const qrRevenue = salesRes.data?.reduce((sum, s) => sum + parseFloat(s.qr_amount || 0), 0) || 0;
            const totalExpenses = expRes.data?.reduce((sum, e) => sum + parseFloat(e.amount), 0) || 0;

            setRevenueMetrics({
                total: salesRevenue + staffCash,
                cash: salesCash + staffCash,
                qr: qrRevenue,
                expenses: totalExpenses
            });

        } catch (error) {
            console.error('Error fetching report data:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSettleDebt = async (staffId, name) => {
        if (!confirm(`¿Deseas marcar la deuda de ${name} como PAGADA?`)) return;

        try {
            setLoading(true);
            const { error } = await supabase
                .from('staff_consumption')
                .update({ type: 'PAID' })
                .eq('profile_id', staffId)
                .eq('type', 'DEBT');

            if (error) throw error;
            alert('Deuda liquidada con éxito');
            fetchReportData();
        } catch (error) {
            console.error('Error settling debt:', error);
            alert('Error al liquidar: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const salesLineData = {
        labels: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
        datasets: [{
            label: 'Ventas Diarias (Bs)',
            data: [65, 59, 80, 81, 56, 55, 40],
            borderColor: '#ff4757',
            backgroundColor: 'rgba(255, 71, 87, 0.1)',
            fill: true,
            tension: 0.4
        }]
    };

    const topProdData = {
        labels: topProducts.map(p => p[0]),
        datasets: [{
            label: 'Unidades Vendidas',
            data: topProducts.map(p => p[1]),
            backgroundColor: ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#70a1ff', '#5352ed', '#2bcbba', '#eb3b5a', '#f7b731', '#20bf6b'],
            borderRadius: 8
        }]
    };

    const chartOptions = {
        indexAxis: 'y', // Makes the chart horizontal
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: false
            }
        }
    };

    if (loading) return <div style={{ padding: '4rem', textAlign: 'center' }}>Cargando analíticas...</div>;

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Reportes y Analíticas</h1>
                    <p style={{ color: 'var(--text-light)' }}>Rendimiento de la sucursal y control de deudas</p>
                </div>

                <div className={styles.filterControls}>
                    <div className={styles.filterGroup}>
                        <button
                            className={filterType === 'day' ? styles.activeFilter : ''}
                            onClick={() => setFilterType('day')}
                        >Día</button>
                        <button
                            className={filterType === 'month' ? styles.activeFilter : ''}
                            onClick={() => setFilterType('month')}
                        >Mes</button>
                        <button
                            className={filterType === 'year' ? styles.activeFilter : ''}
                            onClick={() => setFilterType('year')}
                        >Año</button>
                    </div>
                    <input
                        type={filterType === 'day' ? 'date' : filterType === 'month' ? 'month' : 'number'}
                        className={styles.dateInput}
                        value={filterType === 'year' ? new Date(filterValue).getFullYear() : filterValue.substring(0, filterType === 'month' ? 7 : 10)}
                        onChange={(e) => {
                            let val = e.target.value;
                            if (filterType === 'year') val = `${val}-01-01`;
                            if (filterType === 'month') val = `${val}-01`;
                            setFilterValue(val);
                        }}
                        min={filterType === 'year' ? '2020' : ''}
                        max={filterType === 'year' ? '2030' : ''}
                    />
                </div>
            </header>

            <div className={styles.kpiGrid}>
                <div className={styles.kpiCard}>
                    <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>Ventas Totales</span>
                    <p style={{ fontSize: '1.5rem', fontWeight: 900 }}>Bs{revenueMetrics.total.toFixed(2)}</p>
                    <div className={styles.kpiBadge} style={{ background: 'rgba(46, 213, 115, 0.1)', color: 'var(--success)' }}>
                        Ingreso Bruto
                    </div>
                </div>
                <div className={styles.kpiCard}>
                    <span style={{ fontSize: '0.7rem', opacity: 0.7, color: 'var(--success)' }}>Recaudado en Efectivo</span>
                    <p style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--success)' }}>Bs{revenueMetrics.cash.toFixed(2)}</p>
                    <span style={{ fontSize: '0.6rem', opacity: 0.5 }}>Dinero físico</span>
                </div>
                <div className={styles.kpiCard}>
                    <span style={{ fontSize: '0.7rem', opacity: 0.7, color: 'var(--info)' }}>Recaudado en QR / Transf</span>
                    <p style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--info)' }}>Bs{revenueMetrics.qr.toFixed(2)}</p>
                    <span style={{ fontSize: '0.6rem', opacity: 0.5 }}>Dinero bancarizado</span>
                </div>
                <div className={styles.kpiCard}>
                    <span style={{ fontSize: '0.7rem', opacity: 0.7, color: 'var(--danger)' }}>Gastos Totales (-)</span>
                    <p style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--danger)' }}>Bs{revenueMetrics.expenses.toFixed(2)}</p>
                    <span style={{ fontSize: '0.6rem', opacity: 0.5 }}>Insumos y servicios</span>
                </div>
            </div>

            <div className={styles.grid}>
                <div className={styles.card}>
                    <div className={styles.cardHeader}>
                        <TrendingUp color="var(--primary)" size={18} />
                        <h3>Tendencia de Ventas (7 días)</h3>
                    </div>
                    <Line data={salesLineData} />
                </div>

                <div className={styles.card} style={{ gridColumn: 'span 2' }}>
                    <div className={styles.cardHeader}>
                        <Package color="var(--accent)" size={18} />
                        <h3>Productos Vendidos</h3>
                    </div>
                    <div style={{ height: `${Math.max(300, topProducts.length * 40)}px` }}>
                        <Bar data={topProdData} options={chartOptions} />
                    </div>
                </div>
            </div>

            <div className={styles.tableSection}>
                <div className={styles.cardHeader}>
                    <Users color="var(--info)" size={18} />
                    <h3>Deudas de Personal (Reporte Mensual)</h3>
                </div>
                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>Empleado</th>
                                <th>Total Deuda</th>
                                <th>Estado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {staffDebts.length === 0 ? (
                                <tr><td colSpan="3" style={{ textAlign: 'center', padding: '2rem' }}>No hay deudas activas</td></tr>
                            ) : staffDebts.map(({ id, name, total }) => (
                                <tr key={id}>
                                    <td style={{ fontWeight: 700 }}>{name}</td>
                                    <td className={styles.debtAmount}>Bs{total.toFixed(2)}</td>
                                    <td style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                        <span className={styles.statusBadge}>PENDIENTE PAGO</span>
                                        <button
                                            className={styles.settleBtn}
                                            onClick={() => handleSettleDebt(id, name)}
                                            style={{
                                                padding: '0.4rem 0.8rem',
                                                fontSize: '0.7rem',
                                                background: 'var(--success)',
                                                color: 'white',
                                                borderRadius: '6px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                fontWeight: 800
                                            }}
                                        >
                                            LIQUIDAR DEUDA
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default Reports;
