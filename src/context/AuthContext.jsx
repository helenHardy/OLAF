import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchProfile = async (userId, isMounted = true) => {
        try {
            // 1. Intentar obtener perfil con datos de sucursal
            const { data, error } = await supabase
                .from('profiles')
                .select('*, branches(*)')
                .eq('id', userId)
                .single();

            if (!isMounted) return;

            if (error && error.code === 'PGRST116') { // PGRST116 = No rows found
                console.log('Perfil no encontrado, creando perfil por defecto...');

                // Intentar crear perfil automáticamente
                const { data: newData, error: insertError } = await supabase
                    .from('profiles')
                    .insert([
                        {
                            id: userId,
                            email: user?.email || '',
                            role: 'ADMIN', // Por defecto Admin para el primer usuario
                            full_name: user?.user_metadata?.full_name || 'Usuario Nuevo'
                        }
                    ])
                    .select('*, branches(*)')
                    .single();

                if (!isMounted) return;

                if (insertError) {
                    console.error('Error al auto-crear perfil:', insertError.message);
                    setProfile(null);
                } else {
                    setProfile(newData);
                }
            } else if (error) {
                // Fallback a consulta simple si falla el join (por RLS o falta de sucursal)
                const { data: simpleData, error: simpleError } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .single();

                if (!isMounted) return;
                setProfile(simpleError ? null : simpleData);
            } else {
                setProfile(data);
            }
        } catch (error) {
            console.error('Error inesperado en fetchProfile:', error);
        } finally {
            if (isMounted) setLoading(false);
        }
    };

    useEffect(() => {
        let mounted = true;

        // Safety timeout to prevent infinite loading
        const safetyTimeout = setTimeout(() => {
            if (mounted && loading) {
                console.warn('AuthContext: ⏳ Safety timeout reached. Forcing loading to false.');
                setLoading(false);
            }
        }, 8000);

        const handleAuthChange = async (event, session) => {
            if (!mounted) return;

            console.log('Auth Event:', event);
            const currentUser = session?.user ?? null;
            setUser(currentUser);

            if (currentUser) {
                // Solo recargar perfil si el usuario cambió o no tenemos perfil
                if (!profile || profile.id !== currentUser.id) {
                    await fetchProfile(currentUser.id, mounted);
                }
            } else {
                setProfile(null);
                setLoading(false);
            }
        };

        // 1. Obtener sesión inicial de forma proactiva
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (mounted && session) {
                handleAuthChange('INITIAL_SESSION', session);
            } else if (mounted) {
                setLoading(false);
            }
        });

        // 2. Escuchar cambios (incluye INITIAL_SESSION en algunas versiones)
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            handleAuthChange(event, session);
        });

        return () => {
            mounted = false;
            clearTimeout(safetyTimeout);
            subscription.unsubscribe();
        };
    }, []);

    const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });
    const signOut = () => supabase.auth.signOut();

    const value = {
        user,
        profile,
        loading,
        signIn,
        signOut,
        isAdmin: profile?.role === 'ADMIN',
        isCajero: profile?.role === 'CAJERO',
        isMesero: profile?.role === 'MESERO',
        isCocina: profile?.role === 'COCINA',
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
