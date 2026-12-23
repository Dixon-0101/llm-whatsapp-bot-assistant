import type { Pool } from "pg";
import { DuplicateCustomer } from "../../application/errors/duplicate_customer.js";
import type { CustomerRepository } from "../../application/ports/customer_repository.js";
import { Customer } from "../../domain/customer.js";
import { Nickname } from "../../domain/nickname.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import { businessIdOf, ensureLine, ensurePerson, inTransaction } from "./reference_sql.js";

const UNIQUE_VIOLATION = "23505";
const NICKNAME_CONSTRAINT = "customer_business_nickname_unique";
// El cliente es la relación del comercio con una persona: el teléfono viene de la persona.
const SELECT = `SELECT c.uuid AS id, c.nickname, p.phone, l.phone AS introduced_line
  FROM customer c
  JOIN person p ON p.id = c.person_id
  LEFT JOIN bot_line l ON l.id = c.introduced_line_id
  WHERE c.business_id = ${businessIdOf("$1")} AND c.deleted_at IS NULL`;

interface CustomerRow {
  id: string;
  nickname: string;
  phone: string;
  introduced_line: string | null;
}

/** Clientes de un comercio en PostgreSQL. */
export class PostgresCustomerRepository implements CustomerRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  async add(customer: Customer): Promise<void> {
    try {
      await inTransaction(this.pool, async (client) => {
        const personId = await ensurePerson(client, customer.phone.digits);
        const lineId = customer.introducedLine ? await ensureLine(client, this.businessId, customer.introducedLine.digits) : null;
        await client.query(
          `INSERT INTO customer (uuid, business_id, person_id, nickname, nickname_key, introduced_line_id)
           VALUES ($1, ${businessIdOf("$2")}, $3, $4, $5, $6)`,
          [customer.id, this.businessId, personId, customer.nickname.value, customer.nickname.key, lineId],
        );
      });
    } catch (error) {
      throw toDuplicateCustomer(error) ?? error;
    }
  }

  async update(customer: Customer): Promise<void> {
    const lineId = customer.introducedLine ? await ensureLine(this.pool, this.businessId, customer.introducedLine.digits) : null;
    await this.pool.query(
      `UPDATE customer SET introduced_line_id = $3 WHERE business_id = ${businessIdOf("$1")} AND uuid = $2`,
      [this.businessId, customer.id, lineId],
    );
  }

  findById(id: string): Promise<Customer | null> {
    return this.findOne("c.uuid = $2", id);
  }

  findByNickname(nickname: Nickname): Promise<Customer | null> {
    return this.findOne("c.nickname_key = $2", nickname.key);
  }

  findByPhone(phone: PhoneNumber): Promise<Customer | null> {
    return this.findOne("p.phone = $2", phone.digits);
  }

  async listAll(): Promise<Customer[]> {
    const result = await this.pool.query<CustomerRow>(`${SELECT} ORDER BY c.nickname_key`, [this.businessId]);
    return result.rows.map(toCustomer);
  }

  private async findOne(condition: string, value: string): Promise<Customer | null> {
    const result = await this.pool.query<CustomerRow>(`${SELECT} AND ${condition}`, [this.businessId, value]);
    return result.rows[0] ? toCustomer(result.rows[0]) : null;
  }
}

function toCustomer(row: CustomerRow): Customer {
  return new Customer({
    id: row.id,
    nickname: Nickname.from(row.nickname),
    phone: PhoneNumber.fromInternational(row.phone),
    introducedLine: row.introduced_line ? PhoneNumber.fromInternational(row.introduced_line) : null,
  });
}

function toDuplicateCustomer(error: unknown): DuplicateCustomer | null {
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (code !== UNIQUE_VIOLATION) {
    return null;
  }
  return new DuplicateCustomer(constraint === NICKNAME_CONSTRAINT ? "nickname" : "phone");
}
