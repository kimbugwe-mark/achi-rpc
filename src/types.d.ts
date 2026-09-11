interface RPCRequest {
  requestId: number;
  property: string;
  args: any[];
}

interface RPCResponse {
  requestId: number;
  value: any;
  isError: boolean;
}
