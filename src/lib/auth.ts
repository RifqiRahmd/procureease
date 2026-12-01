import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import pool from '@/src/lib/db';

interface DbUser {
  id: string;
  name: string;
  email: string;
  password: string;
  is_active: boolean;
  role_name: string;
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;

        if (!email || !password) {
          throw new Error('Email dan kata sandi wajib diisi');
        }

        const result = await pool.query<DbUser>(
          `SELECT u.id, u.name, u.email, u.password, u.is_active, r.role_name
           FROM users u
           JOIN roles r ON u.role_id = r.id
           WHERE LOWER(u.email) = $1
           LIMIT 1`,
          [email]
        );

        if (result.rowCount === 0) {
          throw new Error('Email atau kata sandi salah');
        }

        const user = result.rows[0];

        if (!user.is_active) {
          throw new Error('Akun Anda sedang dinonaktifkan');
        }

        if (user.password !== password) {
          throw new Error('Email atau kata sandi salah');
        }

        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role_name,
        };
      },
    }),
  ],
  session: {
    strategy: 'jwt',
  },
  pages: {
    signIn: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
