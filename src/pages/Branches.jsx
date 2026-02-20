import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
    MapPin,
    Phone,
    Plus,
    Edit2,
    Trash2,
    Building2
} from 'lucide-react';
import styles from './Branches.module.css';

const Branches = () => {
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingBranch, setEditingBranch] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        address: '',
        phone: ''
    });

    useEffect(() => {
        fetchBranches();
    }, []);

    const fetchBranches = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('branches')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setBranches(data || []);
        } catch (error) {
            console.error('Error fetching branches:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingBranch) {
                const { error } = await supabase
                    .from('branches')
                    .update(formData)
                    .eq('id', editingBranch.id);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('branches')
                    .insert(formData);
                if (error) throw error;
            }
            setShowModal(false);
            setEditingBranch(null);
            setFormData({ name: '', address: '', phone: '' });
            fetchBranches();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('¿Estás seguro de eliminar esta sucursal? Podría afectar a los usuarios vinculados.')) return;
        try {
            const { error } = await supabase
                .from('branches')
                .delete()
                .eq('id', id);
            if (error) throw error;
            fetchBranches();
        } catch (error) {
            alert('Error al eliminar: ' + error.message);
        }
    };

    const openEdit = (branch) => {
        setEditingBranch(branch);
        setFormData({
            name: branch.name,
            address: branch.address || '',
            phone: branch.phone || ''
        });
        setShowModal(true);
    };

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Gestión de Sucursales</h1>
                    <p style={{ color: 'var(--text-light)' }}>Configura las ubicaciones de tu restaurante</p>
                </div>
                <button className={styles.addBtn} onClick={() => { setEditingBranch(null); setFormData({ name: '', address: '', phone: '' }); setShowModal(true); }}>
                    <Plus size={20} />
                    Nueva Sucursal
                </button>
            </header>

            <div className={styles.grid}>
                {loading ? (
                    <p style={{ gridColumn: '1/-1', textAlign: 'center', padding: '4rem' }}>Cargando sucursales...</p>
                ) : branches.length === 0 ? (
                    <p style={{ gridColumn: '1/-1', textAlign: 'center', padding: '4rem' }}>No hay sucursales registradas</p>
                ) : branches.map(branch => (
                    <div key={branch.id} className={styles.card}>
                        <div className={styles.cardHeader}>
                            <div style={{ padding: '0.75rem', background: 'var(--bg)', borderRadius: '12px' }}>
                                <Building2 size={24} color="var(--primary)" />
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)', background: 'rgba(46, 213, 115, 0.1)', padding: '0.2rem 0.6rem', borderRadius: '50px' }}>ACTIVA</span>
                        </div>

                        <div className={styles.info}>
                            <h3 style={{ fontWeight: 800, fontSize: '1.25rem' }}>{branch.name}</h3>
                            <div className={styles.infoItem}>
                                <MapPin size={16} />
                                <span>{branch.address || 'Sin dirección registrada'}</span>
                            </div>
                            <div className={styles.infoItem}>
                                <Phone size={16} />
                                <span>{branch.phone || 'Sin teléfono'}</span>
                            </div>
                        </div>

                        <div className={styles.actions}>
                            <button className={`${styles.iconBtn} ${styles.editBtn}`} onClick={() => openEdit(branch)}>
                                <Edit2 size={16} />
                                Editar
                            </button>
                            <button className={`${styles.iconBtn} ${styles.deleteBtn}`} onClick={() => handleDelete(branch.id)}>
                                <Trash2 size={16} />
                                Eliminar
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {showModal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>{editingBranch ? 'Editar Sucursal' : 'Nueva Sucursal'}</h2>
                        <form onSubmit={handleSubmit}>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Nombre de la Sucursal</label>
                                <input
                                    type="text" required className={styles.input}
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="Ej: Sucursal Norte"
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Dirección</label>
                                <input
                                    type="text" className={styles.input}
                                    value={formData.address}
                                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                    placeholder="Ej: Calle Principal #123"
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Teléfono de Contacto</label>
                                <input
                                    type="text" className={styles.input}
                                    value={formData.phone}
                                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                    placeholder="Ej: +51 987 654 321"
                                />
                            </div>
                            <div className={styles.modalFooter}>
                                <button type="button" onClick={() => setShowModal(false)} className={styles.cancelBtn}>Cancelar</button>
                                <button type="submit" className={styles.saveBtn}>Guardar Sucursal</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Branches;
