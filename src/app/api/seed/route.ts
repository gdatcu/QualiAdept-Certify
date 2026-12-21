import { NextResponse } from 'next/server';

// SECURITY: this test-data seed endpoint was removed from the deployed app.
// It created or changed data without any authentication. Seed locally with `npm run db:seed`.
export async function GET() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}