// These methods use the authenticated provider session, never a service key.
export function createAccountSecurity(ensure) {
  async function ownClient(expectedUser) {
    const client=await ensure();
    const {data,error}=await client.auth.getUser();
    if(error||!expectedUser||data?.user?.id!==expectedUser)throw new Error('La sesión cambió. Inicia sesión de nuevo.');
    return client;
  }
  return {
    async updateOwnPassword(expectedUser,current,password,nonce=''){
      if(!current||!password||current===password)throw new Error('Elige una contraseña nueva distinta de la actual.');
      const client=await ownClient(expectedUser);
      const {error}=await client.auth.updateUser({current_password:current,password,...(nonce?{nonce}:{})});
      if(error)throw error;
    },
    async requestPasswordNonce(expectedUser){
      const client=await ownClient(expectedUser);
      const {error}=await client.auth.reauthenticate();
      if(error)throw error;
    },
    async closeAccountSessions(expectedUser,scope){
      if(!['local','others','global'].includes(scope))throw new Error('Alcance inválido.');
      const client=await ownClient(expectedUser);
      const {error}=await client.auth.signOut({scope});
      if(error)throw error;
    },
    async accountSecurityOverview(expectedUser){
      const client=await ownClient(expectedUser);
      const {data,error}=await client.rpc('account_security_overview');
      if(error||!Array.isArray(data?.sessions)||!Array.isArray(data?.activity))throw new Error('No se pudo consultar la actividad.');
      return data;
    }
  };
}
