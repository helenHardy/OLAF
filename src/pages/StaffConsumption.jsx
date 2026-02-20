import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Plus
} from 'lucide-react';
import styles from './StaffConsumption.module.css';

const StaffConsumption = () => {
    const [consumptions, setConsumptions] = useState([]);
    const [products, setProducts] = useState([]);
    const [branchProfiles, setBranchProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('list'); // 'list' or 'report'
    const [debtReport, setDebtReport] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [newConsumption, setNewConsumption] = useState({
        profile_id: '',
        product_id: '',
        quantity: 1,
        type: 'PAID'
    });
    const [activeShift, setActiveShift] = useState(null);
    const { profile } = useAuth();

    useEffect(() => {
        fetchData();
        fetchActiveShift();
    }, [profile?.branch_id, profile?.id]);

    const fetchActiveShift = async () => {
        if (!profile?.id) return;
        try {
            const { data, error } = await supabase
                .from('shifts')
                .select('id')
                .eq('user_id', profile.id)
                .eq('status', 'OPEN')
                .maybeSingle();

            if (error) throw error;
            setActiveShift(data);
        } catch (error) {
            console.error('Error fetching active shift:', error);
        }
    };

    const fetchData = async () => {
        if (!profile?.branch_id) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const [consRes, prodRes, profilesRes] = await Promise.all([
                supabase.from('staff_consumption')
                    .select('*, products(name, base_price), profiles(full_name)')
                    .eq('branch_id', profile.branch_id)
                    .order('created_at', { ascending: false }),
                supabase.from('products').select('*'),
                supabase.from('profiles')
                    .select('id, full_name')
                    .order('full_name')
            ]);

            if (consRes.error) throw consRes.error;
            if (prodRes.error) throw prodRes.error;
            if (profilesRes.error) throw profilesRes.error;

            const allCons = consRes.data || [];
            setConsumptions(allCons);
            setProducts(prodRes.data || []);
            setBranchProfiles(profilesRes.data || []);

            // Generate Debt Report
            const debtsByPerson = allCons
                .filter(c => c.type === 'DEBT')
                .reduce((acc, curr) => {
                    const id = curr.profile_id;
                    const name = curr.profiles?.full_name || 'Desconocido';
                    const amount = parseFloat(curr.products?.base_price || 0) * curr.quantity;
                    if (!acc[id]) acc[id] = { name, total: 0, items: {} };

                    // Group by product name within the person's debt
                    const prodName = curr.products?.name || 'Producto';
                    if (!acc[id].items[prodName]) {
                        acc[id].items[prodName] = { qty: 0, subtotal: 0 };
                    }
                    acc[id].items[prodName].qty += curr.quantity;
                    acc[id].items[prodName].subtotal += amount;

                    acc[id].total += amount;
                    return acc;
                }, {});

            setDebtReport(Object.entries(debtsByPerson).map(([id, data]) => ({
                id,
                ...data,
                itemsList: Object.entries(data.items).map(([name, d]) => ({ name, ...d }))
            })));
        } catch (error) {
            console.error('Error fetching data:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddConsumption = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase
                .from('staff_consumption')
                .insert({
                    ...newConsumption,
                    branch_id: profile.branch_id,
                    shift_id: activeShift?.id || null
                });

            if (error) throw error;
            setShowModal(false);
            setNewConsumption({ profile_id: profile.id, product_id: '', quantity: 1, type: 'PAID' });
            fetchData();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    };

    const handleSettleDebt = async (employeeId, employeeName, amount) => {
        if (!activeShift) {
            alert("No hay un turno activo. Abra un turno primero para recibir el pago.");
            return;
        }

        if (!window.confirm(`¿Confirmar liquidación de deuda de Bs${amount.toFixed(2)} para ${employeeName}? El dinero se registrará en el turno actual.`)) return;

        try {
            setLoading(true);
            const { error } = await supabase
                .from('staff_consumption')
                .update({
                    type: 'PAID',
                    shift_id: activeShift.id
                })
                .eq('profile_id', employeeId)
                .eq('branch_id', profile.branch_id)
                .eq('type', 'DEBT');

            if (error) throw error;
            fetchData();
        } catch (error) {
            alert('Error al liquidar deuda: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Consumo de Personal</h1>
                    <p style={{ color: 'var(--text-light)' }}>Registro de consumos, deudas y cortesías</p>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <div className={styles.viewToggle}>
                        <button className={view === 'list' ? styles.activeView : ''} onClick={() => setView('list')}>Historial</button>
                        <button className={view === 'report' ? styles.activeView : ''} onClick={() => setView('report')}>Deudas</button>
                    </div>
                    <button className={styles.addBtn} onClick={() => {
                        setNewConsumption({ ...newConsumption, profile_id: profile.id });
                        setShowModal(true);
                    }}>
                        <Plus size={18} />
                        Nuevo Consumo
                    </button>
                </div>
            </header>

            {view === 'list' ? (
                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>Personal</th>
                                <th>Producto</th>
                                <th>Tipo</th>
                                <th>Monto Est.</th>
                                <th>Fecha</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem' }}>Cargando consumos...</td></tr>
                            ) : consumptions.length === 0 ? (
                                <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem' }}>No hay consumos registrados</td></tr>
                            ) : consumptions.map(con => (
                                <tr key={con.id}>
                                    <td className={styles.name}>{con.profiles?.full_name}</td>
                                    <td>{con.quantity}x {con.products?.name}</td>
                                    <td>
                                        <span className={`${styles.typeBadge} ${styles[con.type.toLowerCase()]}`}>
                                            {con.type === 'PAID' ? 'PAGADO' : con.type === 'DEBT' ? 'DEUDA' : 'GENTILEZA'}
                                        </span>
                                    </td>
                                    <td style={{ fontWeight: 800 }}>Bs{(parseFloat(con.products?.base_price || 0) * con.quantity).toFixed(2)}</td>
                                    <td style={{ color: 'var(--text-light)' }}>{new Date(con.created_at).toLocaleDateString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className={styles.reportGrid}>
                    {debtReport.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '4rem', gridColumn: '1 / -1' }}>No hay deudas pendientes</div>
                    ) : debtReport.map((deb) => (
                        <div key={deb.id} className={styles.debtCard}>
                            <h3 style={{ textTransform: 'uppercase', fontSize: '0.8rem', opacity: 0.6 }}>Empleado</h3>
                            <p style={{ fontWeight: 800, fontSize: '1.2rem', marginBottom: '0.5rem' }}>{deb.name}</p>

                            <h3 style={{ textTransform: 'uppercase', fontSize: '0.7rem', opacity: 0.6, marginTop: '0.5rem' }}>Detalle de Pendientes</h3>
                            <div className={styles.debtItemsList}>
                                {deb.itemsList.map((item, i) => (
                                    <div key={i} className={styles.debtItem}>
                                        <span className={styles.debtItemName}>{item.qty}x {item.name}</span>
                                        <span>Bs{item.subtotal.toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>

                            <h3 style={{ textTransform: 'uppercase', fontSize: '0.8rem', opacity: 0.6 }}>Total a Liquidar</h3>
                            <p style={{ fontWeight: 900, fontSize: '2rem', color: 'var(--primary)' }}>Bs{deb.total.toFixed(2)}</p>

                            <button
                                className={styles.settleBtn}
                                disabled={!activeShift || loading}
                                onClick={() => handleSettleDebt(deb.id, deb.name, deb.total)}
                            >
                                Liquidar Deuda
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Registrar Consumo</h2>
                        <form onSubmit={handleAddConsumption}>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Empleado</label>
                                <select
                                    className={styles.input}
                                    required
                                    value={newConsumption.profile_id}
                                    onChange={(e) => setNewConsumption({ ...newConsumption, profile_id: e.target.value })}
                                >
                                    <option value="">Seleccione personal</option>
                                    {branchProfiles.map(p => (
                                        <option key={p.id} value={p.id}>{p.full_name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Producto</label>
                                <select
                                    className={styles.input}
                                    required
                                    value={newConsumption.product_id}
                                    onChange={(e) => setNewConsumption({ ...newConsumption, product_id: e.target.value })}
                                >
                                    <option value="">Seleccione un producto</option>
                                    {products.map(p => (
                                        <option key={p.id} value={p.id}>{p.name} (Bs{parseFloat(p.base_price).toFixed(2)})</option>
                                    ))}
                                </select>
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Cantidad</label>
                                <input
                                    type="number" className={styles.input}
                                    required min="1"
                                    value={newConsumption.quantity}
                                    onChange={(e) => setNewConsumption({ ...newConsumption, quantity: parseInt(e.target.value) })}
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Tipo de Pago</label>
                                <select
                                    className={styles.input}
                                    value={newConsumption.type}
                                    onChange={(e) => setNewConsumption({ ...newConsumption, type: e.target.value })}
                                >
                                    <option value="PAID">Pagado al instante</option>
                                    <option value="DEBT">Cargar a Deuda</option>
                                    <option value="FREE">Gentileza (Gratis)</option>
                                </select>
                            </div>
                            <div className={styles.footer}>
                                <button type="button" onClick={() => setShowModal(false)} className={styles.btnCancel}>Cancelar</button>
                                <button type="submit" className={styles.btnSave}>Confirmar</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StaffConsumption;
