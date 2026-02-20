import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
    Receipt,
    Plus,
    DollarSign
} from 'lucide-react';
import styles from './Expenses.module.css';

const Expenses = () => {
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [newExpense, setNewExpense] = useState({
        amount: '',
        description: '',
        category: 'Suministros'
    });
    const [activeShift, setActiveShift] = useState(null);
    const { profile } = useAuth();

    useEffect(() => {
        fetchExpenses();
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

    const fetchExpenses = async () => {
        if (!profile?.branch_id) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('expenses')
                .select('*')
                .eq('branch_id', profile.branch_id)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setExpenses(data || []);
        } catch (error) {
            console.error('Error fetching expenses:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddExpense = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase
                .from('expenses')
                .insert({
                    ...newExpense,
                    branch_id: profile.branch_id,
                    user_id: profile.id,
                    shift_id: activeShift?.id || null,
                    amount: parseFloat(newExpense.amount)
                });

            if (error) throw error;
            setShowModal(false);
            setNewExpense({ amount: '', description: '', category: 'Suministros' });
            fetchExpenses();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    };

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Gastos Operativos</h1>
                    <p style={{ color: 'var(--text-light)' }}>Registro de gastos diarios de la sucursal</p>
                </div>
                <button className={styles.addBtn} onClick={() => setShowModal(true)}>
                    <Plus size={18} />
                    Registrar Gasto
                </button>
            </header>

            <div className={styles.tableSection}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Descripción</th>
                            <th>Categoría</th>
                            <th>Monto</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan="4" style={{ textAlign: 'center', padding: '3rem' }}>Cargando gastos...</td></tr>
                        ) : expenses.length === 0 ? (
                            <tr><td colSpan="4" style={{ textAlign: 'center', padding: '3rem' }}>No hay gastos registrados</td></tr>
                        ) : expenses.map(exp => (
                            <tr key={exp.id}>
                                <td>{new Date(exp.created_at).toLocaleDateString()}</td>
                                <td style={{ fontWeight: 600 }}>{exp.description}</td>
                                <td>
                                    <span className={styles.categoryBadge}>{exp.category}</span>
                                </td>
                                <td className={styles.amount}>-Bs{parseFloat(exp.amount).toFixed(2)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Nuevo Gasto</h2>
                        <form onSubmit={handleAddExpense} className={styles.form}>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Monto</label>
                                <div className={styles.iconInput}>
                                    <DollarSign size={18} className={styles.icon} />
                                    <input
                                        type="number" required
                                        className={styles.input}
                                        value={newExpense.amount}
                                        onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Descripción</label>
                                <input
                                    type="text" required
                                    placeholder="Ej: Compra de insumos limpiadores"
                                    className={styles.input}
                                    value={newExpense.description}
                                    onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Categoría</label>
                                <select
                                    className={styles.input}
                                    value={newExpense.category}
                                    onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                                >
                                    <option>Insumos</option>
                                    <option>Limpieza</option>
                                    <option>Mantenimiento</option>
                                    <option>Servicios</option>
                                    <option>Personal</option>
                                    <option>Otros</option>
                                </select>
                            </div>
                            <div className={styles.modalFooter}>
                                <button type="button" onClick={() => setShowModal(false)} className={styles.cancelBtn}>Cancelar</button>
                                <button type="submit" className={styles.saveBtn}>Guardar Gasto</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Expenses;
