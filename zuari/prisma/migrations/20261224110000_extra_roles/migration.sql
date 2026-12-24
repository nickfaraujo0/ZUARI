-- People can hold more than one role and switch between them.
ALTER TABLE "User" ADD COLUMN "extraRoles" "Role"[] DEFAULT ARRAY[]::"Role"[];
