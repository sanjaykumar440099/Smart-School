import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {expect} from '@playwright/test'
export async function balances(){
 const url=new URL(process.env.QA_DB!)
 expect(url.hostname).toBe('127.0.0.1')
 expect(url.pathname).toMatch(/^\/ss_[a-f0-9]{32}$/)
 const {Client}=createRequire(resolve('apps/api/package.json'))('pg')
 const client=new Client({connectionString:url.href,options:'-c default_transaction_read_only=on'})
 await client.connect()
 try{
 const result=await client.query('SELECT s."admissionNumber" AS code, i."billingMonth", i."totalAmount"-i."paidAmount" AS due FROM "FeeInvoice" i JOIN "Student" s ON s.id=i."studentId" ORDER BY i."billingMonth"')
 const map:Record<string,number[]>={}
 for(const row of result.rows)(map[row.code]??=[]).push(Number(row.due))
 const counts=await client.query('SELECT count(*)::int AS payments FROM "FeeCollection"')
 expect(counts.rows[0].payments).toBe(4)
 expect(Object.keys(map)).toHaveLength(9)
 return map
 }finally{await client.end()}
}