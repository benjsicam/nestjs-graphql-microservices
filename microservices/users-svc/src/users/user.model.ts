import { makePaginate, PaginateOptions, PaginationConnection } from 'sequelize-cursor-pagination'
import { Column, Model, Table, DataType, Index } from 'sequelize-typescript'

import { UserDto } from './user.dto'

@Table({
  modelName: 'user',
  tableName: 'users'
})
export class User extends Model<UserDto, UserDto> {
  @Column({
    primaryKey: true,
    type: DataType.UUID,
    defaultValue: DataType.UUIDV1,
    comment: 'The identifier for the user record.'
  })
  id: string

  @Index('user_name')
  @Column({
    type: DataType.TEXT,
    comment: "The user's name."
  })
  name: string

  @Index('user_email')
  @Column({
    type: DataType.TEXT,
    comment: "The user's email."
  })
  email: string

  @Column({
    type: DataType.TEXT,
    comment: "The user's password."
  })
  password: string

  @Column({
    type: DataType.INTEGER,
    comment: "The user's age."
  })
  age: number

  declare static paginate: (options: PaginateOptions<User>) => Promise<PaginationConnection<User>>
}

User.paginate = makePaginate(User)
