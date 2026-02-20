import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Clock,
    Unlock,
    DollarSign,
    AlertCircle,
    Package,
    CheckCircle,
    History,
    Eye,
    X,
    ChevronRight,
    AlertTriangle,
    TrendingUp,
    Plus,
    ArrowUpRight,
    ArrowDownRight,
    Utensils
} from 'lucide-react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import styles from './Shifts.module.css';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

const Shifts = () => {
    const [activeShift, setActiveShift] = useState(null);
    const [loading, setLoading] = useState(true);
    const [initialCash, setInitialCash] = useState('');
    const [finalCash, setFinalCash] = useState('');
    const [incidents, setIncidents] = useState('');
    const [salesTotal, setSalesTotal] = useState(0);
    const [qrTotal, setQrTotal] = useState(0);
    const [expensesTotal, setExpensesTotal] = useState(0);
    const [staffPaidTotal, setStaffPaidTotal] = useState(0);
    const [openOrdersCount, setOpenOrdersCount] = useState(0);

    // Premium Dashboard State
    const [transactions, setTransactions] = useState([]);
    const [hourlySales, setHourlySales] = useState([]);
    const [showExpenseModal, setShowExpenseModal] = useState(false);
    const [showStaffModal, setShowStaffModal] = useState(false);
    const [profilesList, setProfilesList] = useState([]);
    const [productsList, setProductsList] = useState([]);
    const [newEx, setNewEx] = useState({ amount: '', desc: '', cat: 'Otros' });
    const [newStaff, setNewStaff] = useState({ prodId: '', profileId: '', qty: 1, type: 'PAID' });

    // Handover State
    const [handoverProducts, setHandoverProducts] = useState([]);
    const [previousHandover, setPreviousHandover] = useState([]);
    const [fetchingHandover, setFetchingHandover] = useState(false);

    // History and Audit State
    const [activeTab, setActiveTab] = useState('caja'); // 'caja' or 'historial'
    const [shiftHistory, setShiftHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [selectedShift, setSelectedShift] = useState(null);
    const [auditDetails, setAuditDetails] = useState(null);

    const { profile, isAdmin } = useAuth();

    useEffect(() => {
        if (activeTab === 'caja') {
            fetchActiveShift();
            fetchMetadata();
        } else {
            fetchShiftHistory();
        }
    }, [profile?.id, activeTab]);

    const fetchMetadata = async () => {
        if (!profile?.branch_id) return;
        const [{ data: prods }, { data: profs }] = await Promise.all([
            supabase.from('products').select('id, name').order('name'),
            supabase.from('profiles').select('id, full_name').eq('branch_id', profile.branch_id)
        ]);
        setProductsList(prods || []);
        setProfilesList(profs || []);
    };

    const fetchActiveShift = async () => {
        if (!profile?.id) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('shifts')
                .select('*')
                .eq('user_id', profile.id)
                .eq('status', 'OPEN')
                .maybeSingle();

            if (error && error.code !== 'PGRST116') throw error;

            if (data) {
                setActiveShift(data);
                const { data: sales, error: salesError } = await supabase
                    .from('sales')
                    .select('id, cash_amount, qr_amount, created_at, total_amount')
                    .eq('shift_id', data.id)
                    .eq('status', 'PAID');

                if (salesError) throw salesError;
                const cash = sales?.reduce((sum, s) => sum + parseFloat(s.cash_amount || 0), 0) || 0;
                const qr = sales?.reduce((sum, s) => sum + parseFloat(s.qr_amount || 0), 0) || 0;
                setSalesTotal(cash);
                setQrTotal(qr);

                // Fetch Expenses for this shift
                const { data: expenses, error: expError } = await supabase
                    .from('expenses')
                    .select('*, profiles(full_name)')
                    .eq('shift_id', data.id);
                if (expError) throw expError;
                setExpensesTotal(expenses?.reduce((sum, e) => sum + parseFloat(e.amount), 0) || 0);

                // Fetch Staff Paid Consumption for this shift
                const { data: consumptions, error: consError } = await supabase
                    .from('staff_consumption')
                    .select('*, products(name, base_price), profiles(full_name)')
                    .eq('shift_id', data.id);
                if (consError) throw consError;
                const paidCons = consumptions?.filter(c => c.type === 'PAID') || [];
                setStaffPaidTotal(paidCons.reduce((sum, c) => sum + (parseFloat(c.products?.base_price || 0) * c.quantity), 0) || 0);

                // Consolidate list of transactions (Ledger)
                const txs = [
                    ...(sales?.map(s => ({
                        id: s.id, type: 'SALE', amount: parseFloat(s.total_amount), time: s.created_at,
                        desc: `Venta (${parseFloat(s.cash_amount) > 0 ? 'EFE' : ''}${parseFloat(s.cash_amount) > 0 && parseFloat(s.qr_amount) > 0 ? '+' : ''}${parseFloat(s.qr_amount) > 0 ? 'QR' : ''})`
                    })) || []),
                    ...(expenses?.map(e => ({
                        id: e.id, type: 'EXPENSE', amount: -parseFloat(e.amount), time: e.created_at,
                        desc: `${e.description} (${e.profiles?.full_name})`
                    })) || []),
                    ...(consumptions?.map(c => ({
                        id: c.id, type: 'STAFF',
                        amount: c.type === 'PAID' ? (parseFloat(c.products?.base_price || 0) * c.quantity) : 0,
                        time: c.created_at,
                        desc: `${c.products?.name} x${c.quantity} (${c.type === 'DEBT' ? 'DEUDA' : 'PAGADO'}) - ${c.profiles?.full_name}`
                    })) || [])
                ].sort((a, b) => new Date(b.time) - new Date(a.time));
                setTransactions(txs);

                // Process Hourly Sales Data
                const hourlyMap = {};
                sales?.forEach(s => {
                    const hour = new Date(s.created_at).getHours();
                    hourlyMap[hour] = (hourlyMap[hour] || 0) + parseFloat(s.total_amount);
                });
                setHourlySales(hourlyMap);

                // Fetch Open Orders
                const { count, error: openError } = await supabase
                    .from('sales')
                    .select('*', { count: 'exact', head: true })
                    .eq('branch_id', profile.branch_id)
                    .eq('status', 'OPEN');
                if (!openError) setOpenOrdersCount(count || 0);

                fetchHandoverProducts();
            } else {
                setActiveShift(null);
                fetchPreviousHandover();
            }
        } catch (error) {
            console.error('Error fetching shift:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleQuickExpense = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('expenses').insert({
                amount: parseFloat(newEx.amount),
                description: newEx.desc,
                category: newEx.cat,
                shift_id: activeShift.id,
                branch_id: profile.branch_id,
                user_id: profile.id
            });
            if (error) throw error;
            setShowExpenseModal(false);
            setNewEx({ amount: '', desc: '', cat: 'Otros' });
            fetchActiveShift();
        } catch (error) { alert(error.message); }
    };

    const handleQuickStaff = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('staff_consumption').insert({
                product_id: newStaff.prodId,
                profile_id: newStaff.profileId,
                quantity: parseFloat(newStaff.qty),
                type: newStaff.type,
                shift_id: activeShift.id,
                branch_id: profile.branch_id
            });
            if (error) throw error;
            setShowStaffModal(false);
            setNewStaff({ prodId: '', profileId: '', qty: 1, type: 'PAID' });
            fetchActiveShift();
        } catch (error) { alert(error.message); }
    };

    const fetchHandoverProducts = async () => {
        try {
            setFetchingHandover(true);
            const { data, error } = await supabase
                .from('products')
                .select(`
                    id,
                    name,
                    categories(name),
                    inventory(id, quantity)
                `)
                .eq('has_stock', true)
                .eq('inventory.branch_id', profile?.branch_id || '');

            if (error) throw error;

            setHandoverProducts(data.map(p => ({
                id: p.id,
                name: p.name,
                category: p.categories?.name || 'Varios',
                expected: p.inventory?.[0]?.quantity || 0,
                physical: p.inventory?.[0]?.quantity || 0
            })));
        } catch (error) {
            console.error('Error fetching handover products:', error);
        } finally {
            setFetchingHandover(false);
        }
    };

    const fetchPreviousHandover = async () => {
        try {
            const { data: currentProducts } = await supabase
                .from('products')
                .select(`
                    id,
                    name,
                    categories(name),
                    inventory(id, quantity)
                `)
                .eq('has_stock', true)
                .eq('inventory.branch_id', profile?.branch_id || '');

            const { data: lastShift } = await supabase
                .from('shifts')
                .select('id, final_cash')
                .eq('branch_id', profile?.branch_id || '')
                .eq('status', 'CLOSED')
                .order('end_time', { ascending: false })
                .limit(1)
                .single();

            if (lastShift) {
                setInitialCash(lastShift.final_cash.toString());
                const { data: handoverData } = await supabase
                    .from('shift_inventory')
                    .select('id, product_id, physical_quantity')
                    .eq('shift_id', lastShift.id);

                const mergedHandover = (currentProducts || []).map(p => {
                    const reported = handoverData?.find(h => h.product_id === p.id);
                    return {
                        id: reported?.id,
                        product_id: p.id,
                        name: p.name,
                        category: p.categories?.name || 'Varios',
                        system_expected: p.inventory?.[0]?.quantity || 0,
                        physical_quantity: reported ? reported.physical_quantity : (p.inventory?.[0]?.quantity || 0),
                        received: reported ? reported.physical_quantity : (p.inventory?.[0]?.quantity || 0),
                        verified: false,
                        note: reported ? '' : 'No reportado por turno anterior',
                        previous_shift_id: lastShift.id
                    };
                });
                setPreviousHandover(mergedHandover);
            } else {
                setPreviousHandover((currentProducts || []).map(p => ({
                    product_id: p.id,
                    name: p.name,
                    category: p.categories?.name || 'Varios',
                    system_expected: p.inventory?.[0]?.quantity || 0,
                    physical_quantity: p.inventory?.[0]?.quantity || 0,
                    received: p.inventory?.[0]?.quantity || 0,
                    verified: false,
                    note: 'Primer turno / Sin registro previo'
                })));
            }
        } catch (error) {
            console.error('Error fetching handover info:', error);
        }
    };

    const fetchShiftHistory = async () => {
        try {
            setHistoryLoading(true);
            const { data, error } = await supabase
                .from('shifts')
                .select(`
                    *,
                    profiles(full_name)
                `)
                .order('created_at', { ascending: false })
                .limit(20);

            if (error) throw error;
            setShiftHistory(data || []);
        } catch (error) {
            console.error('Error fetching history:', error);
        } finally {
            setHistoryLoading(false);
        }
    };

    const fetchShiftDetails = async (shift) => {
        try {
            setSelectedShift(shift);
            setShowAuditModal(true);
            setAuditDetails(null);

            const { data: inventory, error } = await supabase
                .from('shift_inventory')
                .select(`
                    *,
                    products(name, categories(name))
                `)
                .eq('shift_id', shift.id);

            if (error) throw error;

            const [{ data: sales }, { data: expenses }, { data: cons }] = await Promise.all([
                supabase.from('sales').select('*, cash_amount, qr_amount, created_at, total_amount').eq('shift_id', shift.id).eq('status', 'PAID'),
                supabase.from('expenses').select('*, profiles(full_name)').eq('shift_id', shift.id),
                supabase.from('staff_consumption').select('*, products(name, base_price), profiles(full_name)').eq('shift_id', shift.id)
            ]);

            const cashSales = sales?.reduce((sum, s) => sum + parseFloat(s.cash_amount || 0), 0) || 0;
            const qrSales = sales?.reduce((sum, s) => sum + parseFloat(s.qr_amount || 0), 0) || 0;
            const expensesHist = expenses?.reduce((sum, e) => sum + parseFloat(e.amount), 0) || 0;
            const paidHist = cons?.filter(c => c.type === 'PAID') || [];
            const staffPaidHist = paidHist.reduce((sum, c) => sum + (parseFloat(c.products?.base_price || 0) * c.quantity), 0) || 0;

            const txs = [
                ...(sales?.map(s => ({
                    id: s.id, type: 'SALE', amount: parseFloat(s.total_amount), time: s.created_at,
                    desc: `Venta (${parseFloat(s.cash_amount) > 0 ? 'EFE' : ''}${parseFloat(s.cash_amount) > 0 && parseFloat(s.qr_amount) > 0 ? '+' : ''}${parseFloat(s.qr_amount) > 0 ? 'QR' : ''})`
                })) || []),
                ...(expenses?.map(e => ({
                    id: e.id, type: 'EXPENSE', amount: -parseFloat(e.amount), time: e.created_at,
                    desc: `${e.description} (${e.profiles?.full_name})`
                })) || []),
                ...(cons?.map(c => ({
                    id: c.id, type: 'STAFF',
                    amount: c.type === 'PAID' ? (parseFloat(c.products?.base_price || 0) * c.quantity) : 0,
                    time: c.created_at,
                    desc: `${c.products?.name} x${c.quantity} (${c.type === 'DEBT' ? 'DEUDA' : 'PAGADO'}) - ${c.profiles?.full_name}`
                })) || [])
            ].sort((a, b) => new Date(b.time) - new Date(a.time));

            setAuditDetails({
                inventory: inventory || [],
                cashSales,
                qrTotal: qrSales,
                expenses: expensesHist,
                staffPaid: staffPaidHist,
                transactions: txs
            });
        } catch (error) {
            console.error('Error fetching audit details:', error);
        }
    };

    const handleOpenShift = async () => {
        if (!initialCash) return;
        try {
            setLoading(true);
            const { data: newShift, error: shiftErr } = await supabase
                .from('shifts')
                .insert({
                    user_id: profile.id,
                    branch_id: profile.branch_id,
                    initial_cash: parseFloat(initialCash),
                    status: 'OPEN'
                })
                .select()
                .single();

            if (shiftErr) throw shiftErr;

            if (previousHandover.length > 0) {
                for (const item of previousHandover) {
                    if (item.id) {
                        await supabase
                            .from('shift_inventory')
                            .update({
                                received_quantity: parseFloat(item.received),
                                reception_note: item.note || (item.received !== item.physical_quantity ? 'Discrepancia en recepción' : null)
                            })
                            .eq('id', item.id);
                    } else if (item.previous_shift_id) {
                        await supabase
                            .from('shift_inventory')
                            .insert({
                                shift_id: item.previous_shift_id,
                                product_id: item.product_id,
                                expected_quantity: item.system_expected,
                                physical_quantity: item.system_expected,
                                received_quantity: parseFloat(item.received),
                                difference: 0,
                                reception_note: 'No reportado por turno anterior. Verificado al entrar.'
                            });
                    }
                }
            }

            setActiveShift(newShift);
            fetchHandoverProducts();
        } catch (error) {
            alert('Error opening shift: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleCloseShift = async () => {
        if (!finalCash) return;
        try {
            const { error: shiftErr } = await supabase
                .from('shifts')
                .update({
                    end_time: new Date().toISOString(),
                    final_cash: parseFloat(finalCash),
                    incidents: incidents,
                    status: 'CLOSED'
                })
                .eq('id', activeShift.id);

            if (shiftErr) throw shiftErr;

            if (handoverProducts.length > 0) {
                const handoverRows = handoverProducts.map(p => ({
                    shift_id: activeShift.id,
                    product_id: p.id,
                    expected_quantity: p.expected,
                    physical_quantity: parseFloat(p.physical),
                    difference: parseFloat(p.physical) - p.expected
                }));

                const { error: invErr } = await supabase
                    .from('shift_inventory')
                    .insert(handoverRows);

                if (invErr) throw invErr;
            }

            setActiveShift(null);
            setFinalCash('');
            setIncidents('');
            setHandoverProducts([]);
            fetchPreviousHandover();
        } catch (error) {
            alert('Error closing shift: ' + error.message);
        }
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: 'rgba(255,255,255,0.4)', font: { size: 10 } } },
            x: { grid: { display: false }, ticks: { color: 'rgba(255,255,255,0.4)', font: { size: 10 } } }
        }
    };

    const chartData = {
        labels: Array.from({ length: 24 }, (_, i) => `${i}:00`),
        datasets: [{
            label: 'Ventas',
            data: Array.from({ length: 24 }, (_, i) => hourlySales[i] || 0),
            borderColor: '#ff4757',
            backgroundColor: 'rgba(255, 71, 87, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 2
        }]
    };

    if (loading) return <div style={{ padding: '4rem', textAlign: 'center' }}>Cargando información de turno...</div>;

    return (
        <div className={styles.container}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Gestión de Turnos</h1>
                    <p style={{ color: 'var(--text-light)' }}>Control de caja y horario de trabajo</p>
                </div>

                <div className={styles.tabs}>
                    <div
                        className={`${styles.tab} ${activeTab === 'caja' ? styles.activeTab : ''}`}
                        onClick={() => setActiveTab('caja')}
                    >
                        Caja Actual
                    </div>
                    <div
                        className={`${styles.tab} ${activeTab === 'historial' ? styles.activeTab : ''}`}
                        onClick={() => setActiveTab('historial')}
                    >
                        Historial
                    </div>
                </div>
            </header>

            {activeTab === 'caja' ? (
                <>
                    {!activeShift ? (
                        <div className={styles.card}>
                            <Unlock size={48} color="var(--success)" style={{ marginBottom: '1.5rem' }} />
                            <h2 style={{ marginBottom: '1rem' }}>Abrir Nuevo Turno</h2>

                            {previousHandover.length > 0 && (
                                <div className={styles.previousHandover}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--info)' }}>
                                        <Package size={18} />
                                        <span style={{ fontWeight: 700 }}>Verificación de Entrega</span>
                                    </div>

                                    <div className={styles.handoverContainer} style={{ background: 'var(--surface)', marginBottom: '1rem' }}>
                                        <table className={styles.handoverTable}>
                                            <thead>
                                                <tr>
                                                    <th>Producto</th>
                                                    <th style={{ textAlign: 'center' }}>Entregado</th>
                                                    <th style={{ textAlign: 'center' }}>Recibido</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {Object.entries(
                                                    previousHandover.reduce((acc, item) => {
                                                        const cat = item.category || 'Varios';
                                                        if (!acc[cat]) acc[cat] = [];
                                                        acc[cat].push(item);
                                                        return acc;
                                                    }, {})
                                                ).map(([category, items]) => (
                                                    <React.Fragment key={category}>
                                                        <tr>
                                                            <td colSpan="3" style={{ background: 'rgba(255,255,255,0.02)', fontWeight: 800, fontSize: '0.75rem', color: 'var(--primary)', padding: '0.5rem 1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                                {category}
                                                            </td>
                                                        </tr>
                                                        {items.map((item) => {
                                                            const originalIdx = previousHandover.findIndex(ph => ph.product_id === item.product_id);
                                                            return (
                                                                <tr key={item.product_id}>
                                                                    <td>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={item.verified}
                                                                                onChange={(e) => {
                                                                                    const newHandover = [...previousHandover];
                                                                                    newHandover[originalIdx].verified = e.target.checked;
                                                                                    setPreviousHandover(newHandover);
                                                                                }}
                                                                            />
                                                                            <strong>{item.name}</strong>
                                                                        </div>
                                                                    </td>
                                                                    <td style={{ textAlign: 'center' }}>{item.physical_quantity}</td>
                                                                    <td style={{ textAlign: 'center' }}>
                                                                        <input
                                                                            type="number"
                                                                            className={styles.stockInput}
                                                                            style={{ width: '60px', padding: '0.2rem' }}
                                                                            value={item.received}
                                                                            onChange={(e) => {
                                                                                const newHandover = [...previousHandover];
                                                                                newHandover[originalIdx].received = e.target.value;
                                                                                if (e.target.value !== item.physical_quantity) {
                                                                                    newHandover[originalIdx].verified = true;
                                                                                }
                                                                                setPreviousHandover(newHandover);
                                                                            }}
                                                                        />
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </React.Fragment>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <p style={{ fontSize: '0.8rem', color: 'var(--text-light)', fontStyle: 'italic' }}>
                                        💡 Verifique el stock físico. Ajuste "Recibido" si detecta faltantes.
                                    </p>
                                </div>
                            )}

                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Fondo Inicial de Caja</label>
                                <div className={styles.iconInput}>
                                    <DollarSign size={18} className={styles.icon} />
                                    <input
                                        type="number"
                                        className={styles.input}
                                        value={initialCash}
                                        onChange={(e) => setInitialCash(e.target.value)}
                                    />
                                </div>
                                <button onClick={handleOpenShift} className={`${styles.btn} ${styles.btnSuccess}`} style={{ marginTop: '1rem' }}>
                                    INICIAR TURNO
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            <div className={styles.activeCard}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Clock size={20} color="var(--accent)" />
                                        <span style={{ fontWeight: 700 }}>Turno Activo</span>
                                    </div>
                                    <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>
                                        Inició: {new Date(activeShift.start_time).toLocaleTimeString()}
                                    </span>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                                    <div style={{ background: 'rgba(255,255,255,0.05)', padding: '0.8rem', borderRadius: '12px' }}>
                                        <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>Dinero Inicial</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem' }}>Bs{parseFloat(activeShift.initial_cash).toFixed(2)}</p>
                                    </div>
                                    <div style={{ background: 'rgba(46, 213, 115, 0.1)', padding: '0.8rem', borderRadius: '12px' }}>
                                        <span style={{ fontSize: '0.65rem', color: 'var(--success)' }}>Ventas Efectivo (+)</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--success)' }}>Bs{salesTotal.toFixed(2)}</p>
                                    </div>
                                    <div style={{ background: 'rgba(46, 213, 115, 0.1)', padding: '0.8rem', borderRadius: '12px' }}>
                                        <span style={{ fontSize: '0.65rem', color: 'var(--success)' }}>Consumo Personal (+)</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--success)' }}>Bs{staffPaidTotal.toFixed(2)}</p>
                                    </div>
                                    <div style={{ background: 'rgba(255, 71, 87, 0.1)', padding: '0.8rem', borderRadius: '12px' }}>
                                        <span style={{ fontSize: '0.65rem', color: 'var(--danger)' }}>Gastos (-)</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--danger)' }}>Bs{expensesTotal.toFixed(2)}</p>
                                    </div>
                                    <div style={{ background: 'rgba(30,144,255,0.1)', padding: '0.8rem', borderRadius: '12px' }}>
                                        <span style={{ fontSize: '0.65rem', color: 'var(--info)' }}>Ventas QR/Transf</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--info)' }}>Bs{qrTotal.toFixed(2)}</p>
                                        <span style={{ fontSize: '0.5rem', opacity: 0.5 }}>*No afecta la caja física</span>
                                    </div>
                                    <div style={{ background: 'var(--surface)', padding: '0.8rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
                                        <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>Ventas Totales</span>
                                        <p style={{ fontWeight: 800, fontSize: '1.1rem' }}>Bs{(salesTotal + qrTotal).toFixed(2)}</p>
                                    </div>
                                </div>
                                <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(46, 213, 115, 0.1)', borderRadius: '12px', border: '1px solid var(--success)' }}>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>Efectivo Esperado</span>
                                    <p style={{ fontWeight: 900, fontSize: '1.5rem', color: 'var(--success)' }}>
                                        Bs{(parseFloat(activeShift.initial_cash) + salesTotal + staffPaidTotal - expensesTotal).toFixed(2)}
                                    </p>
                                    <div style={{ fontSize: '0.7rem', opacity: 0.6, marginTop: '0.25rem' }}>
                                        Formula: Inicial + Ventas + Consumo - Gastos
                                    </div>
                                </div>

                                {/* Premium Dashboard Elements */}
                                <div className={styles.dashboardRow}>
                                    <div className={styles.chartCard}>
                                        <div className={styles.cardHeaderSmall}>
                                            <TrendingUp size={16} />
                                            <span>Tendencia de Ventas (Hoy)</span>
                                        </div>
                                        <div style={{ height: '180px' }}>
                                            <Line data={chartData} options={chartOptions} />
                                        </div>
                                    </div>

                                    <div className={styles.ledgerCard}>
                                        <div className={styles.cardHeaderSmall}>
                                            <History size={16} />
                                            <span>Libro de Turno</span>
                                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                                                <button onClick={() => setShowExpenseModal(true)} className={styles.miniActionBtn} title="Registrar Gasto">
                                                    <ArrowDownRight size={14} />
                                                </button>
                                                <button onClick={() => setShowStaffModal(true)} className={styles.miniActionBtn} title="Consumo Personal">
                                                    <Utensils size={14} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className={styles.ledgerList}>
                                            {transactions.length === 0 ? (
                                                <p style={{ opacity: 0.4, textAlign: 'center', padding: '1rem', fontSize: '0.8rem' }}>Sin movimientos aún</p>
                                            ) : (
                                                transactions.map(tx => (
                                                    <div key={`${tx.type}-${tx.id}`} className={styles.ledgerItem}>
                                                        <div className={styles.txIcon} style={{
                                                            background: tx.type === 'SALE' ? 'rgba(46, 213, 115, 0.1)' : tx.type === 'EXPENSE' ? 'rgba(255, 71, 87, 0.1)' : 'rgba(30, 144, 255, 0.1)',
                                                            color: tx.type === 'SALE' ? 'var(--success)' : tx.type === 'EXPENSE' ? 'var(--danger)' : 'var(--info)'
                                                        }}>
                                                            {tx.type === 'SALE' ? <ArrowUpRight size={12} /> : tx.type === 'EXPENSE' ? <ArrowDownRight size={12} /> : <Utensils size={12} />}
                                                        </div>
                                                        <div className={styles.txInfo}>
                                                            <p className={styles.txDesc}>{tx.desc}</p>
                                                            <p className={styles.txTime}>{new Date(tx.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                        </div>
                                                        <div className={styles.txAmount} style={{ color: tx.amount < 0 ? 'var(--danger)' : 'inherit' }}>
                                                            {tx.amount !== 0 ? `${tx.amount < 0 ? '-' : '+'}Bs${Math.abs(tx.amount).toFixed(2)}` : '--'}
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                                {/* End Premium Elements */}
                            </div>

                            <div className={styles.card}>
                                <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Cerrar Turno</h3>

                                {openOrdersCount > 0 && (
                                    <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'rgba(255, 184, 0, 0.1)', borderRadius: '12px', border: '1px solid var(--warning)', color: 'var(--warning)', fontSize: '0.85rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontWeight: 900 }}>
                                            <AlertTriangle size={18} />
                                            ¡CUENTAS ABIERTAS!
                                        </div>
                                        Hay {openOrdersCount} mesa(s) o pedido(s) sin cobrar. Para cuadrar la caja correctamente, debes cerrarlos o cobrarlos en el POS antes de finalizar el turno.
                                    </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                                    <div className={styles.handoverContainer}>
                                        <table className={styles.handoverTable}>
                                            <thead>
                                                <tr>
                                                    <th>Producto</th>
                                                    <th style={{ textAlign: 'center' }}>Sistema</th>
                                                    <th style={{ textAlign: 'center' }}>Físico</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {Object.entries(
                                                    handoverProducts.reduce((acc, p) => {
                                                        const cat = p.category || 'Varios';
                                                        if (!acc[cat]) acc[cat] = [];
                                                        acc[cat].push(p);
                                                        return acc;
                                                    }, {})
                                                ).map(([category, items]) => (
                                                    <React.Fragment key={category}>
                                                        <tr>
                                                            <td colSpan="3" style={{ background: 'rgba(255,255,255,0.02)', fontWeight: 800, fontSize: '0.75rem', color: 'var(--primary)', padding: '0.5rem 1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                                {category}
                                                            </td>
                                                        </tr>
                                                        {items.map((p) => {
                                                            const originalIdx = handoverProducts.findIndex(hp => hp.id === p.id);
                                                            return (
                                                                <tr key={p.id}>
                                                                    <td><strong>{p.name}</strong></td>
                                                                    <td style={{ textAlign: 'center' }}>{p.expected}</td>
                                                                    <td style={{ textAlign: 'center' }}>
                                                                        <input
                                                                            type="number"
                                                                            className={styles.stockInput}
                                                                            value={p.physical}
                                                                            onChange={(e) => {
                                                                                const newProducts = [...handoverProducts];
                                                                                newProducts[originalIdx].physical = e.target.value;
                                                                                setHandoverProducts(newProducts);
                                                                            }}
                                                                        />
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </React.Fragment>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Efectivo Final</label>
                                        <input
                                            type="number"
                                            className={styles.input}
                                            value={finalCash}
                                            onChange={(e) => setFinalCash(e.target.value)}
                                        />
                                    </div>

                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Incidencias</label>
                                        <textarea
                                            className={styles.input}
                                            style={{ minHeight: '80px' }}
                                            value={incidents}
                                            onChange={(e) => setIncidents(e.target.value)}
                                        />
                                    </div>

                                    <button onClick={handleCloseShift} className={`${styles.btn} ${styles.btnPrimary}`}>
                                        FINALIZAR TURNO
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <div className={styles.card} style={{ padding: '0', overflow: 'hidden' }}>
                    <div style={{ padding: '2rem 2rem 1rem' }}>
                        <h3 style={{ fontWeight: 800 }}>Historial de Turnos</h3>
                    </div>
                    {historyLoading ? (
                        <div style={{ padding: '4rem', textAlign: 'center' }}>Cargando...</div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className={styles.historyTable}>
                                <thead>
                                    <tr>
                                        <th>Fecha / Usuario</th>
                                        <th>Inicial</th>
                                        <th>Final</th>
                                        <th>Diferencia</th>
                                        <th style={{ width: '80px' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shiftHistory.map(shift => {
                                        const expected = parseFloat(shift.initial_cash) + (shift.sales_total || 0);
                                        const diff = shift.final_cash ? (parseFloat(shift.final_cash) - expected) : 0;
                                        return (
                                            <tr key={shift.id}>
                                                <td>
                                                    <div className={styles.userCell}>
                                                        <span className={styles.userName}>{shift.profiles?.full_name}</span>
                                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                                                            {new Date(shift.created_at).toLocaleDateString()}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td>Bs{parseFloat(shift.initial_cash).toFixed(2)}</td>
                                                <td>
                                                    <span className={styles.cashTotal}>
                                                        {shift.final_cash ? `Bs${parseFloat(shift.final_cash).toFixed(2)}` : 'En curso'}
                                                    </span>
                                                </td>
                                                <td className={diff < 0 ? styles.diffBad : diff > 0 ? styles.diffGood : styles.diffNeutral}>
                                                    {shift.final_cash ? `${diff > 0 ? '+' : ''}${diff.toFixed(2)}` : '-'}
                                                </td>
                                                <td>
                                                    <button className={styles.btn} onClick={() => fetchShiftDetails(shift)}>
                                                        <Eye size={18} color="var(--primary)" />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {showAuditModal && selectedShift && (
                <div className={styles.modalOverlay} onClick={() => setShowAuditModal(false)}>
                    <div className={styles.modal} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ fontWeight: 800 }}>Detalle de Turno</h2>
                            <button onClick={() => setShowAuditModal(false)} className={styles.btn} style={{ background: 'var(--bg)' }}>
                                <X size={20} />
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                            <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: '12px' }}>
                                <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>Usuario</span>
                                <p style={{ fontWeight: 700 }}>{selectedShift.profiles?.full_name}</p>
                            </div>
                            <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: '12px' }}>
                                <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>Fecha</span>
                                <p style={{ fontWeight: 700 }}>{new Date(selectedShift.created_at).toLocaleString()}</p>
                            </div>
                        </div>

                        <div style={{ background: 'var(--bg)', padding: '1.25rem', borderRadius: '12px', marginBottom: '2rem' }}>
                            <h3 style={{ fontSize: '0.8rem', opacity: 0.6, textTransform: 'uppercase', marginBottom: '1rem' }}>Resumen de Caja</h3>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', textAlign: 'center' }}>
                                <div style={{ background: 'rgba(255,255,255,0.05)', padding: '0.5rem', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>Inicial</span>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem' }}>Bs{parseFloat(selectedShift.initial_cash).toFixed(2)}</p>
                                </div>
                                <div style={{ background: 'rgba(46, 213, 115, 0.05)', padding: '0.5rem', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--success)' }}>Ventas Efec (+)</span>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--success)' }}>Bs{auditDetails?.cashSales?.toFixed(2) || '0.00'}</p>
                                </div>
                                <div style={{ background: 'rgba(46, 213, 115, 0.05)', padding: '0.5rem', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--success)' }}>Consumo (+)</span>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--success)' }}>Bs{auditDetails?.staffPaid?.toFixed(2) || '0.00'}</p>
                                </div>
                                <div style={{ background: 'rgba(255, 71, 87, 0.05)', padding: '0.5rem', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--danger)' }}>Gastos (-)</span>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--danger)' }}>Bs{auditDetails?.expenses?.toFixed(2) || '0.00'}</p>
                                </div>
                                <div style={{ background: 'rgba(30,144,255,0.05)', padding: '0.5rem', borderRadius: '8px' }}>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--info)' }}>Ventas QR</span>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--info)' }}>Bs{auditDetails?.qrTotal?.toFixed(2) || '0.00'}</p>
                                </div>
                                <div style={{ background: 'var(--surface)', padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
                                    <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>Esperado</span>
                                    <p style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                        Bs{(parseFloat(selectedShift.initial_cash) + (auditDetails?.cashSales || 0) + (auditDetails?.staffPaid || 0) - (auditDetails?.expenses || 0)).toFixed(2)}
                                    </p>
                                </div>
                                <div style={{ gridColumn: 'span 3', background: 'var(--surface)', padding: '1rem', borderRadius: '12px', border: '2px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ textAlign: 'left' }}>
                                        <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>Dinero Físico en Caja</span>
                                        <p style={{ fontWeight: 900, fontSize: '1.25rem' }}>Bs{parseFloat(selectedShift.final_cash || 0).toFixed(2)}</p>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>Diferencia Total</span>
                                        {(() => {
                                            const expected = parseFloat(selectedShift.initial_cash) + (auditDetails?.cashSales || 0) + (auditDetails?.staffPaid || 0) - (auditDetails?.expenses || 0);
                                            const diff = parseFloat(selectedShift.final_cash || 0) - expected;
                                            return (
                                                <p style={{ fontWeight: 900, fontSize: '1.25rem', color: diff < 0 ? 'var(--danger)' : diff > 0 ? 'var(--success)' : 'inherit' }}>
                                                    {diff > 0 ? '+' : ''}{diff < 0 ? '-' : ''}Bs{Math.abs(diff).toFixed(2)}
                                                </p>
                                            );
                                        })()}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem' }}>Detalle de Transacciones</h3>
                        <div className={styles.ledgerList} style={{ maxHeight: '200px', marginBottom: '2rem', border: '1px solid var(--border)', borderRadius: '12px', padding: '1rem' }}>
                            {auditDetails?.transactions?.length === 0 ? (
                                <p style={{ opacity: 0.4, textAlign: 'center', padding: '1rem', fontSize: '0.8rem' }}>Sin movimientos en este turno</p>
                            ) : (
                                auditDetails?.transactions?.map(tx => (
                                    <div key={`${tx.type}-${tx.id}`} className={styles.ledgerItem}>
                                        <div className={styles.txIcon} style={{
                                            background: tx.type === 'SALE' ? 'rgba(46, 213, 115, 0.1)' : tx.type === 'EXPENSE' ? 'rgba(255, 71, 87, 0.1)' : 'rgba(30, 144, 255, 0.1)',
                                            color: tx.type === 'SALE' ? 'var(--success)' : tx.type === 'EXPENSE' ? 'var(--danger)' : 'var(--info)'
                                        }}>
                                            {tx.type === 'SALE' ? <ArrowUpRight size={12} /> : tx.type === 'EXPENSE' ? <ArrowDownRight size={12} /> : <Utensils size={12} />}
                                        </div>
                                        <div className={styles.txInfo}>
                                            <p className={styles.txDesc}>{tx.desc}</p>
                                            <p className={styles.txTime}>{new Date(tx.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                        </div>
                                        <div className={styles.txAmount} style={{ color: tx.amount < 0 ? 'var(--danger)' : 'inherit' }}>
                                            {tx.amount !== 0 ? `${tx.amount < 0 ? '-' : '+'}Bs${Math.abs(tx.amount).toFixed(2)}` : '--'}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem' }}>Entrega de Inventario</h3>
                        <div className={styles.handoverContainer}>
                            <table className={styles.handoverTable}>
                                <thead>
                                    <tr>
                                        <th>Producto</th>
                                        <th style={{ textAlign: 'center' }}>Entregó</th>
                                        <th style={{ textAlign: 'center' }}>Recibió</th>
                                        <th style={{ textAlign: 'center' }}>Discrep.</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {!auditDetails ? (
                                        <tr><td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }}>Auditando...</td></tr>
                                    ) : auditDetails.inventory?.length === 0 ? (
                                        <tr><td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }}>Sin datos de inventario.</td></tr>
                                    ) : (
                                        Object.entries(
                                            auditDetails.inventory.reduce((acc, item) => {
                                                const cat = item.products?.categories?.name || 'Varios';
                                                if (!acc[cat]) acc[cat] = [];
                                                acc[cat].push(item);
                                                return acc;
                                            }, {})
                                        ).map(([category, items]) => (
                                            <React.Fragment key={category}>
                                                <tr>
                                                    <td colSpan="4" style={{ background: 'rgba(255,255,255,0.02)', fontWeight: 800, fontSize: '0.75rem', color: 'var(--primary)', padding: '0.5rem 1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                        {category}
                                                    </td>
                                                </tr>
                                                {items.map((item) => {
                                                    const disc = parseFloat(item.received_quantity || item.physical_quantity) - item.physical_quantity;
                                                    return (
                                                        <tr key={item.id}>
                                                            <td><strong>{item.products?.name}</strong></td>
                                                            <td style={{ textAlign: 'center' }}>{item.physical_quantity}</td>
                                                            <td style={{ textAlign: 'center' }}>{item.received_quantity || item.physical_quantity}</td>
                                                            <td style={{ textAlign: 'center' }} className={disc !== 0 ? styles.diffBad : styles.diffNeutral}>
                                                                {disc !== 0 ? (disc > 0 ? `+${disc}` : disc) : 'OK'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </React.Fragment>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {auditDetails?.inventory?.filter(i => i.reception_note).map(i => (
                            <div key={i.id} className={styles.discrepancyCard}>
                                <div className={styles.discrepancyTitle}>
                                    <AlertTriangle size={16} />
                                    <span>Conflicto en {i.products?.name}</span>
                                </div>
                                <p style={{ fontSize: '0.85rem', opacity: 0.8 }}>{i.reception_note}</p>
                            </div>
                        ))}

                        <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
                            <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '0.5rem' }}>Incidencias</h3>
                            <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>{selectedShift.incidents || 'Ninguna.'}</p>
                        </div>
                    </div>
                </div>
            )}
            {showExpenseModal && (
                <div className={styles.modalOverlay} onClick={() => setShowExpenseModal(false)}>
                    <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ fontWeight: 800 }}>Registrar Gasto Rápido</h2>
                            <button onClick={() => setShowExpenseModal(false)} className={styles.miniActionBtn}><X size={16} /></button>
                        </div>
                        <form onSubmit={handleQuickExpense} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Monto</label>
                                <input type="number" required className={styles.input} value={newEx.amount} onChange={e => setNewEx({ ...newEx, amount: e.target.value })} />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Descripción</label>
                                <input type="text" required className={styles.input} value={newEx.desc} onChange={e => setNewEx({ ...newEx, desc: e.target.value })} />
                            </div>
                            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>GUARDAR GASTO</button>
                        </form>
                    </div>
                </div>
            )}

            {showStaffModal && (
                <div className={styles.modalOverlay} onClick={() => setShowStaffModal(false)}>
                    <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <div className={styles.modalHeader}>
                            <h2 style={{ fontWeight: 800 }}>Consumo de Personal</h2>
                            <button onClick={() => setShowStaffModal(false)} className={styles.miniActionBtn}><X size={16} /></button>
                        </div>
                        <form onSubmit={handleQuickStaff} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Colaborador</label>
                                <select required className={styles.input} value={newStaff.profileId} onChange={e => setNewStaff({ ...newStaff, profileId: e.target.value })}>
                                    <option value="">Seleccionar...</option>
                                    {profilesList.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                                </select>
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Producto</label>
                                <select required className={styles.input} value={newStaff.prodId} onChange={e => setNewStaff({ ...newStaff, prodId: e.target.value })}>
                                    <option value="">Seleccionar...</option>
                                    {productsList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Tipo</label>
                                <select className={styles.input} value={newStaff.type} onChange={e => setNewStaff({ ...newStaff, type: e.target.value })}>
                                    <option value="PAID">Pagado (Afecta Caja)</option>
                                    <option value="DEBT">Deuda (No afecta Caja)</option>
                                </select>
                            </div>
                            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>REGISTRAR CONSUMO</button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Shifts;
