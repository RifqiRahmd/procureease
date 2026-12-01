import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';

export async function GET() {
  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        current_user AS username,
        NOW() AS connected_at
    `);

    return NextResponse.json({
      success: true,
      message: 'PostgreSQL Connected Successfully!',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Database Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Database Connection Failed',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
