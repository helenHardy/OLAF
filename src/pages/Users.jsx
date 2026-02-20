import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
    UserPlus,
    Edit,
    Trash2,
    Shield,
    Building
} from 'lucide-react';
import styles from './Users.module.css';

import { createClient } from '@supabase/supabase-js';

const Users = () => {
    const [users, setUsers] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [formData, setFormData] = useState({
        full_name: '',
        role: 'MESERO',
        branch_id: '',
        email: '',
        password: ''
    });

    useEffect(() => {
        fetchUsers();
        fetchBranches();
    }, []);

    const fetchUsers = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('profiles')
                .select('*, branches(name)')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setUsers(data || []);
        } catch (error) {
            console.error('Error fetching users:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchBranches = async () => {
        const { data } = await supabase.from('branches').select('*');
        setBranches(data || []);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setLoading(true);
            if (editingUser) {
                const { error } = await supabase
                    .from('profiles')
                    .update({
                        full_name: formData.full_name,
                        role: formData.role,
                        branch_id: formData.branch_id
                    })
                    .eq('id', editingUser.id);

                if (error) throw error;
                alert('Usuario actualizado con éxito');
            } else {
                // Professional Creation Flow:
                // 1. Create a non-polluting client for sign up
                const tempClient = createClient(
                    import.meta.env.VITE_SUPABASE_URL,
                    import.meta.env.VITE_SUPABASE_ANON_KEY,
                    { auth: { persistSession: false } }
                );

                // 2. Sign up the new user
                const { data: authData, error: authError } = await tempClient.auth.signUp({
                    email: formData.email,
                    password: formData.password,
                });

                if (authError) throw authError;

                if (authData.user) {
                    // 3. Profiles table is updated automatically by trigger OR we do it manually if no trigger
                    // To be safe and since we have RLS enabled for admins, we update/insert the profile data
                    const { error: profileError } = await supabase
                        .from('profiles')
                        .insert({
                            id: authData.user.id,
                            email: formData.email,
                            full_name: formData.full_name,
                            role: formData.role,
                            branch_id: formData.branch_id || null
                        });

                    if (profileError) throw profileError;
                    alert('Usuario creado con éxito. Ya puede iniciar sesión.');
                }
            }
            setShowModal(false);
            setEditingUser(null);
            setFormData({ full_name: '', role: 'MESERO', branch_id: '', email: '', password: '' });
            fetchUsers();
        } catch (error) {
            alert('Error: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const openEdit = (user) => {
        setEditingUser(user);
        setFormData({
            full_name: user.full_name || '',
            role: user.role,
            branch_id: user.branch_id || '',
            email: user.email
        });
        setShowModal(true);
    };

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Gestión de Usuarios</h1>
                    <p style={{ color: 'var(--text-light)' }}>Administra el personal y sus permisos</p>
                </div>
                <button className={styles.addBtn} onClick={() => { setEditingUser(null); setFormData({ full_name: '', role: 'MESERO', branch_id: '', email: '', password: '' }); setShowModal(true); }}>
                    <UserPlus size={20} />
                    Nuevo Usuario
                </button>
            </header>

            <div className={styles.tableCard}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>Nombre</th>
                            <th>Email</th>
                            <th>Rol</th>
                            <th>Sucursal</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem' }}>Cargando usuarios...</td></tr>
                        ) : users.length === 0 ? (
                            <tr><td colSpan="5" style={{ textAlign: 'center', padding: '3rem' }}>No hay usuarios registrados</td></tr>
                        ) : users.map(user => (
                            <tr key={user.id}>
                                <td style={{ fontWeight: 700 }}>{user.full_name || 'Sin nombre'}</td>
                                <td style={{ color: 'var(--text-light)' }}>{user.email}</td>
                                <td>
                                    <span className={`${styles.roleBadge} ${styles[user.role]}`}>
                                        {user.role}
                                    </span>
                                </td>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                                        <Building size={14} />
                                        {user.branches?.name || 'No asignado'}
                                    </div>
                                </td>
                                <td>
                                    <button className={styles.iconBtn} onClick={() => openEdit(user)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer' }}>
                                        <Edit size={18} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h2 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>{editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}</h2>
                        <form onSubmit={handleSubmit}>
                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Nombre Completo</label>
                                <input
                                    type="text" required className={styles.input}
                                    value={formData.full_name}
                                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                                />
                            </div>

                            <div className={styles.inputGroup}>
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Email</label>
                                <input
                                    type="email"
                                    required={!editingUser}
                                    disabled={editingUser}
                                    className={styles.input}
                                    value={formData.email}
                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                    style={editingUser ? { background: 'var(--bg)', cursor: 'not-allowed' } : {}}
                                />
                            </div>

                            {!editingUser && (
                                <div className={styles.inputGroup}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Contraseña</label>
                                    <input
                                        type="password" required className={styles.input}
                                        value={formData.password}
                                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                        placeholder="Mínimo 6 caracteres"
                                    />
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <div className={styles.inputGroup}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Rol de Usuario</label>
                                    <select
                                        className={styles.input}
                                        value={formData.role}
                                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                                    >
                                        <option value="ADMIN">ADMIN</option>
                                        <option value="CAJERO">CAJERO</option>
                                        <option value="MESERO">MESERO</option>
                                        <option value="COCINA">COCINA</option>
                                    </select>
                                </div>
                                <div className={styles.inputGroup}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Asignar Sucursal</label>
                                    <select
                                        className={styles.input}
                                        value={formData.branch_id}
                                        onChange={(e) => setFormData({ ...formData, branch_id: e.target.value })}
                                    >
                                        <option value="">Seleccionar suc...</option>
                                        {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className={styles.footer}>
                                <button type="button" onClick={() => setShowModal(false)} className={styles.btnCancel}>Cancelar</button>
                                <button type="submit" disabled={loading} className={styles.btnSave}>
                                    {loading ? 'Procesando...' : editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Users;
